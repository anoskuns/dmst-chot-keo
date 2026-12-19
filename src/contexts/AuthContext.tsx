import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updatePassword,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  auth,
  firebaseInitializationError,
  googleProvider,
  isAppCheckEnabled,
  isFirebaseConfigured,
  isFirebaseReady,
  missingFirebaseEnvVars,
} from '../lib/firebase';
import {
  addUserFavorite,
  deleteUserTrip,
  ensureUserProfile,
  fetchSharedRoomFromFirestore,
  removeUserFavorite,
  sanitizeDocId,
  saveSharedRoomToFirestore,
  subscribeUserFavorites,
  subscribeUserProfile,
  subscribeUserTrips,
  updateUserProfileDoc,
  updateUserTripStatus,
  upsertUserTripFromRoom,
} from '../services/firestoreService';
import {
  deleteUserRoomHistoryEntry,
  subscribeUserRoomHistory,
} from '../services/realtimeRoomService';
import {
  RoomData,
  TripRole,
  TripStatus,
  UserFavorite,
  UserProfile,
  UserRoomHistoryEntry,
  UserTrip,
} from '../types/room';

function isRestrictedInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /FBAN|FBAV|Instagram|Zalo|Line\/|TikTok|BytedanceWebview|wv\)/i.test(ua);
}

export function formatAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: string }).code)
      : '';

  switch (code) {
    case 'auth/invalid-email':
      return 'Định dạng email không hợp lệ.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Email hoặc mật khẩu không chính xác.';
    case 'auth/email-already-in-use':
      return 'Email này đã được đăng ký. Hãy chuyển sang đăng nhập.';
    case 'auth/weak-password':
      return 'Mật khẩu quá yếu. Vui lòng nhập ít nhất 6 ký tự.';
    case 'auth/too-many-requests':
      return 'Hệ thống đang bận hoặc bạn thử đăng nhập quá nhanh. Vui lòng đợi vài chục giây rồi thử lại.';
    case 'auth/quota-exceeded':
    case 'resource-exhausted':
      return 'Hệ thống đăng nhập đang quá tải tạm thời do có nhiều người truy cập cùng lúc. Vui lòng thử lại sau ít phút.';
    case 'auth/popup-closed-by-user':
      return 'Cửa sổ đăng nhập Google đã bị đóng trước khi hoàn tất.';
    case 'auth/popup-blocked':
      return 'Trình duyệt đã chặn cửa sổ bật lên. Đang chuyển sang đăng nhập trực tiếp...';
    case 'auth/unauthorized-domain': {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      return `Tên miền${host ? ` "${host}"` : ' hiện tại'} chưa được cấp phép trong Firebase Console (Authentication → Settings → Authorized domains).`;
    }
    case 'auth/operation-not-allowed':
      return 'Phương thức đăng nhập Email/Password hoặc Google chưa được bật trên hệ thống.';
    case 'auth/requires-recent-login':
      return 'Vui lòng đăng xuất và đăng nhập lại trước khi thực hiện thao tác này.';
    case 'auth/network-request-failed':
      return 'Mất kết nối mạng. Vui lòng kiểm tra Internet và thử lại.';
    default: {
      const baseMessage =
        error instanceof Error && error.message
          ? error.message
          : 'Có lỗi xảy ra khi xác thực. Vui lòng thử lại.';
      return code && !baseMessage.includes(code)
        ? `Không thể xác thực (${code}). Vui lòng thử lại.`
        : baseMessage;
    }
  }
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  trips: UserTrip[];
  roomHistory: UserRoomHistoryEntry[];
  favorites: UserFavorite[];
  authReady: boolean;
  isFirebaseConfigured: boolean;
  isFirebaseReady: boolean;
  isAppCheckEnabled: boolean;
  missingFirebaseEnvVars: string[];
  firebaseInitError: string | null;
  redirectAuthError: string | null;
  clearRedirectAuthError: () => void;
  isPasswordAccount: boolean;
  signInWithGoogle: (options?: { preferRedirect?: boolean }) => Promise<'popup' | 'redirect'>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (displayName: string, email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  saveProfile: (patch: { displayName: string; photoURL: string; bio: string }) => Promise<void>;
  syncRoomWithAccount: (
    room: RoomData,
    role?: TripRole,
    syncScope?: 'all' | 'planner',
    options?: { throwOnError?: boolean }
  ) => Promise<void>;
  changeTripStatus: (tripId: string, status: TripStatus) => Promise<void>;
  removeTrip: (tripId: string) => Promise<void>;
  isFavorited: (itemType: 'room' | 'place', itemId: string) => boolean;
  toggleFavorite: (input: Omit<UserFavorite, 'id' | 'uid' | 'createdAtMs'>) => Promise<void>;
  /** Lazily activates trips & favorites realtime listeners (called by Profile/Solo views). */
  enableProfileCollections: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function buildOptimisticProfile(firebaseUser: User, displayNameOverride?: string): UserProfile {
  const isGoogle = firebaseUser.providerData?.some((p) => p.providerId === 'google.com');
  const now = Date.now();
  const fallbackName =
    displayNameOverride?.trim() ||
    firebaseUser.displayName?.trim() ||
    (firebaseUser.email ? firebaseUser.email.split('@')[0] : 'Thành viên Chốt Kèo');

  return {
    uid: firebaseUser.uid,
    displayName: fallbackName,
    email: firebaseUser.email || '',
    photoURL: firebaseUser.photoURL || '',
    bio: '',
    authProvider: isGoogle ? 'google' : 'password',
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [trips, setTrips] = useState<UserTrip[]>([]);
  const [roomHistory, setRoomHistory] = useState<UserRoomHistoryEntry[]>([]);
  const [favorites, setFavorites] = useState<UserFavorite[]>([]);
  const [profileCollectionsEnabled, setProfileCollectionsEnabled] = useState(false);
  const [authReady, setAuthReady] = useState(!isFirebaseReady);
  const [redirectAuthError, setRedirectAuthError] = useState<string | null>(null);
  const ensureProfileInFlightRef = useRef<Map<string, Promise<UserProfile>>>(new Map());
  const ensuredProfileUidRef = useRef<string | null>(null);
  const reconciledHistoryCodesRef = useRef<Set<string>>(new Set());
  const reconciledTripIdsRef = useRef<Set<string>>(new Set());

  const enableProfileCollections = useCallback(() => {
    setProfileCollectionsEnabled(true);
  }, []);

  const ensureProfileDeduped = useCallback(
    (firebaseUser: User, displayNameOverride?: string): Promise<UserProfile> => {
      const existing = ensureProfileInFlightRef.current.get(firebaseUser.uid);
      if (existing) return existing;

      const promise = ensureUserProfile(firebaseUser, displayNameOverride).finally(() => {
        ensureProfileInFlightRef.current.delete(firebaseUser.uid);
      });
      ensureProfileInFlightRef.current.set(firebaseUser.uid, promise);
      return promise;
    },
    []
  );

  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      setUser(null);
      return;
    }

    let cancelled = false;

const PENDING_GOOGLE_REDIRECT_KEY = 'chotkeo_pending_google_redirect_v1';

    // Complete mobile / in-app browser Google redirect sign-in if returning from Google OAuth
    const hadPendingRedirect = (() => {
      try {
        return window.sessionStorage.getItem(PENDING_GOOGLE_REDIRECT_KEY) === '1';
      } catch {
        return false;
      }
    })();

    void getRedirectResult(auth)
      .then((result) => {
        try {
          window.sessionStorage.removeItem(PENDING_GOOGLE_REDIRECT_KEY);
        } catch {
          // ignore
        }
        if (cancelled) return;
        if (result?.user) {
          setRedirectAuthError(null);
          setUser(result.user);
          setProfile((prev) =>
            prev?.uid === result.user.uid ? prev : buildOptimisticProfile(result.user)
          );
          void ensureProfileDeduped(result.user).catch(() => {
            // Handled via onAuthStateChanged subscription
          });
        } else if (hadPendingRedirect && !auth?.currentUser) {
          // Modern Chrome/Safari blocks 3rd-party cookies between *.firebaseapp.com and *.vercel.app during redirect
          setRedirectAuthError(
            'Trình duyệt vừa chặn phiên đăng nhập chuyển hướng Google (do chính sách chặn cookie bên thứ 3 trên tên miền Vercel). Hãy bấm nút "Đăng nhập với Google" (cửa sổ bật lên) trên Chrome/Safari, hoặc đăng nhập bằng Email & Mật khẩu.'
          );
        }
      })
      .catch((err) => {
        try {
          window.sessionStorage.removeItem(PENDING_GOOGLE_REDIRECT_KEY);
        } catch {
          // ignore
        }
        if (!cancelled) {
          const msg = formatAuthError(err);
          console.error('Google redirect sign-in failed:', err);
          setRedirectAuthError(msg);
        }
      });

    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      if (cancelled) return;
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        ensuredProfileUidRef.current = null;
        reconciledHistoryCodesRef.current.clear();
        reconciledTripIdsRef.current.clear();
        setProfile(null);
        setTrips([]);
        setRoomHistory([]);
        setFavorites([]);
        setProfileCollectionsEnabled(false);
      } else {
        setProfile((prev) =>
          prev?.uid === firebaseUser.uid ? prev : buildOptimisticProfile(firebaseUser)
        );
      }
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [ensureProfileDeduped]);

  // Core lightweight login listeners: only profile + recent room history (always needed on Home/Room).
  // Heavy personal collections (trips & favorites) stay lazy until Profile/Solo is opened,
  // saving ~50% of Firestore Spark read quota during high-concurrency group room logins.
  useEffect(() => {
    if (!authReady || !user || !isFirebaseReady) return;
    let active = true;

    setProfile((prev) => (prev?.uid === user.uid ? prev : buildOptimisticProfile(user)));

    const unsubProfile = subscribeUserProfile(user.uid, (next) => {
      if (!active) return;
      if (next) {
        ensuredProfileUidRef.current = user.uid;
        setProfile(next);
      }
    });
    const unsubHistory = subscribeUserRoomHistory(
      user.uid,
      (next) => {
        if (active) setRoomHistory(next);
      },
      () => {
        // Silently ignore if rules/index not yet deployed
      }
    );

    if (ensuredProfileUidRef.current !== user.uid) {
      void ensureProfileDeduped(user)
        .then((ensured) => {
          if (active) {
            ensuredProfileUidRef.current = user.uid;
            setProfile(ensured);
          }
        })
        .catch((err) => {
          console.error('Failed to initialize user profile:', err);
        });
    }

    return () => {
      active = false;
      unsubProfile();
      unsubHistory();
    };
  }, [authReady, user, ensureProfileDeduped]);

  // Lazy listeners for personal Trips & Favorites — only attached once user opens Profile or Solo.
  useEffect(() => {
    if (!authReady || !user || !isFirebaseReady || !profileCollectionsEnabled) return;
    let active = true;

    const unsubTrips = subscribeUserTrips(user.uid, (next) => {
      if (active) setTrips(next);
    });
    const unsubFavs = subscribeUserFavorites(user.uid, (next) => {
      if (active) setFavorites(next);
    });

    return () => {
      active = false;
      unsubTrips();
      unsubFavs();
    };
  }, [authReady, user, profileCollectionsEnabled]);

  // Automatically remove ghost rooms from `roomHistory` when the room was deleted from Firebase /rooms/{code}
  useEffect(() => {
    if (!authReady || !user || !isFirebaseReady || roomHistory.length === 0) return;
    let cancelled = false;
    const toCheck = roomHistory
      .slice(0, 8)
      .filter((entry) => entry.roomCode && !reconciledHistoryCodesRef.current.has(entry.roomCode));

    if (toCheck.length === 0) return;

    void Promise.all(
      toCheck.map(async (entry) => {
        const code = sanitizeDocId(entry.roomCode.toUpperCase());
        reconciledHistoryCodesRef.current.add(entry.roomCode);
        try {
          const exists = await fetchSharedRoomFromFirestore(code);
          if (!exists && !cancelled) {
            await deleteUserRoomHistoryEntry(user.uid, code);
            setRoomHistory((prev) => prev.filter((item) => item.roomCode !== entry.roomCode));
          }
        } catch {
          // Network/offline error: do not delete user's history
        }
      })
    );

    return () => {
      cancelled = true;
    };
  }, [authReady, user, roomHistory]);

  // Automatically remove ghost rooms from `trips` (Hồ sơ kèo) when the room was deleted from Firebase /rooms/{code}
  useEffect(() => {
    if (!authReady || !user || !isFirebaseReady || !profileCollectionsEnabled || trips.length === 0) {
      return;
    }
    let cancelled = false;
    const toCheck = trips.filter(
      (trip) => trip.roomCode && !reconciledTripIdsRef.current.has(trip.id)
    );
    if (toCheck.length === 0) return;

    void Promise.all(
      toCheck.map(async (trip) => {
        const code = sanitizeDocId(trip.roomCode.toUpperCase());
        reconciledTripIdsRef.current.add(trip.id);
        try {
          const exists = await fetchSharedRoomFromFirestore(code);
          if (!exists && !cancelled) {
            await deleteUserTrip(user.uid, trip.id);
            setTrips((prev) => prev.filter((item) => item.id !== trip.id));
          }
        } catch {
          // Network/offline error: keep local trip intact
        }
      })
    );

    return () => {
      cancelled = true;
    };
  }, [authReady, user, profileCollectionsEnabled, trips]);

  const signInWithGoogle = useCallback(
    async (options?: { preferRedirect?: boolean }): Promise<'popup' | 'redirect'> => {
      if (!auth || !googleProvider) {
        throw new Error(
          'Firebase chưa được cấu hình. Vui lòng thiết lập các biến VITE_FIREBASE_* trong Secrets.'
        );
      }

      if (options?.preferRedirect || isRestrictedInAppBrowser()) {
        try {
          window.sessionStorage.setItem('chotkeo_pending_google_redirect_v1', '1');
        } catch {
          // ignore
        }
        await signInWithRedirect(auth, googleProvider);
        return 'redirect';
      }

      try {
        const cred = await signInWithPopup(auth, googleProvider);
        // Apply immediate local auth state so modal closes instantly without waiting for Firestore
        setUser(cred.user);
        setProfile((prev) =>
          prev?.uid === cred.user.uid ? prev : buildOptimisticProfile(cred.user)
        );
        void ensureProfileDeduped(cred.user).catch(() => {
          // Background profile sync retries automatically in AuthProvider effect
        });
        return 'popup';
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: string }).code)
            : '';

        if (
          code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment'
        ) {
          try {
            window.sessionStorage.setItem('chotkeo_pending_google_redirect_v1', '1');
          } catch {
            // ignore
          }
          await signInWithRedirect(auth, googleProvider);
          return 'redirect';
        }
        throw err;
      }
    },
    [ensureProfileDeduped]
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      if (!auth) throw new Error('Firebase chưa được cấu hình.');
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      setUser(cred.user);
      setProfile((prev) =>
        prev?.uid === cred.user.uid ? prev : buildOptimisticProfile(cred.user)
      );
      void ensureProfileDeduped(cred.user).catch(() => {
        // Background profile sync
      });
    },
    [ensureProfileDeduped]
  );

  const signUpWithEmail = useCallback(
    async (displayName: string, email: string, password: string) => {
      if (!auth) throw new Error('Firebase chưa được cấu hình.');
      const cleanName = displayName.trim();
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (cleanName) {
        await updateProfile(cred.user, { displayName: cleanName });
      }
      setUser(cred.user);
      setProfile(buildOptimisticProfile(cred.user, cleanName));
      void ensureProfileDeduped(cred.user, cleanName).catch(() => {
        // Background profile sync
      });
    },
    [ensureProfileDeduped]
  );

  const sendPasswordReset = useCallback(async (email: string) => {
    if (!auth) throw new Error('Firebase chưa được cấu hình.');
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    if (!auth) throw new Error('Firebase chưa được cấu hình.');
    const currentUser = auth.currentUser;
    if (!currentUser || !currentUser.email) {
      throw new Error('Bạn chưa đăng nhập bằng tài khoản email.');
    }
    const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
    await reauthenticateWithCredential(currentUser, credential);
    await updatePassword(currentUser, newPassword);
  }, []);

  const signOutUser = useCallback(async () => {
    if (!auth) return;
    await signOut(auth);
  }, []);

  const saveProfile = useCallback(
    async (patch: { displayName: string; photoURL: string; bio: string }) => {
      if (!auth) throw new Error('Firebase chưa được cấu hình.');
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error('Chưa đăng nhập.');
      await updateUserProfileDoc(currentUser.uid, patch);
      await updateProfile(currentUser, {
        displayName: patch.displayName.trim(),
        photoURL: patch.photoURL.trim() || null,
      });
    },
    []
  );

  const syncRoomWithAccount = useCallback(
    async (
      room: RoomData,
      explicitRole?: TripRole,
      syncScope: 'all' | 'planner' = 'all',
      options?: { throwOnError?: boolean }
    ) => {
      if (room.isDemo) return;
      if (!auth || !isFirebaseReady) {
        if (options?.throwOnError) {
          throw new Error(
            'Firebase chưa được cấu hình hoặc chưa sẵn sàng. Không thể tạo phòng chia sẻ realtime.'
          );
        }
        return;
      }
      const currentUser = auth.currentUser;
      if (!currentUser) {
        if (options?.throwOnError) {
          throw new Error('Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại và thử lại.');
        }
        return;
      }
      try {
        await saveSharedRoomToFirestore(room, currentUser.uid, syncScope);

        const existingTrip = trips.find((t) => t.roomCode === sanitizeDocId(room.code));
        const inferredRole: TripRole =
          explicitRole ||
          existingTrip?.role ||
          (room.ownerId === currentUser.uid ? 'creator' : 'participant');

        // Keep user profile & trip history sync non-blocking so a minor profile hiccup
        // never blocks sharing a room that is already persisted in /rooms/{code}
        void ensureUserProfile(currentUser)
          .then(() => upsertUserTripFromRoom(currentUser.uid, room, inferredRole))
          .catch((tripErr) => {
            console.warn('Could not sync user trip history:', tripErr);
          });
      } catch (err) {
        console.error('Could not sync room to Firestore:', err);
        if (options?.throwOnError) {
          const msg = err instanceof Error ? err.message : '';
          if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
            let debugDetail = '';
            try {
              const parsed = JSON.parse(msg) as { path?: string; operationType?: string; error?: string };
              if (parsed.path) {
                debugDetail = ` [${parsed.operationType ?? 'WRITE'} ${parsed.path}]`;
              }
            } catch {
              // ignore non-JSON error
            }
            throw new Error(
              `Không có quyền ghi phòng lên Firebase Firestore (PERMISSION_DENIED)${debugDetail}. Nguyên nhân thường gặp: bản firestore.rules trên Firebase Console chưa cập nhật các trường mới (selectionMode, preferenceVotingStatus). Hãy copy toàn bộ file firestore.rules trong dự án → dán vào Firebase Console → Firestore Database → Rules → nhấn Publish rồi thử lại.`
            );
          }
          if (msg.includes('offline') || msg.includes('unavailable') || msg.includes('network')) {
            throw new Error(
              'Không thể kết nối tới Firebase Firestore. Hãy kiểm tra kết nối mạng hoặc cấu hình Firestore Database.'
            );
          }
          throw new Error(
            msg || 'Không thể lưu phòng lên Firebase để chia sẻ realtime. Vui lòng thử lại.'
          );
        }
      }
    },
    [trips]
  );

  const changeTripStatus = useCallback(async (tripId: string, status: TripStatus) => {
    if (!auth) return;
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    await updateUserTripStatus(currentUser.uid, tripId, status);
  }, []);

  const removeTrip = useCallback(async (tripId: string) => {
    if (!auth) return;
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    await deleteUserTrip(currentUser.uid, tripId);
  }, []);

  const isFavorited = useCallback(
    (itemType: 'room' | 'place', itemId: string) => {
      const favId = sanitizeDocId(`${itemType}-${itemId}`);
      return favorites.some((f) => f.id === favId);
    },
    [favorites]
  );

  const toggleFavorite = useCallback(
    async (input: Omit<UserFavorite, 'id' | 'uid' | 'createdAtMs'>) => {
      if (!auth || !isFirebaseReady) {
        throw new Error('Firebase chưa được cấu hình để lưu yêu thích.');
      }
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error('Vui lòng đăng nhập với Google để lưu yêu thích.');
      setProfileCollectionsEnabled(true);
      await ensureUserProfile(currentUser);
      const favId = sanitizeDocId(`${input.itemType}-${input.itemId}`);
      const exists = favorites.some((f) => f.id === favId);
      if (exists) {
        await removeUserFavorite(currentUser.uid, favId);
      } else {
        await addUserFavorite(currentUser.uid, input);
      }
    },
    [favorites]
  );

  const isPasswordAccount = useMemo(
    () => Boolean(user?.providerData?.some((p) => p.providerId === 'password')),
    [user]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      trips,
      roomHistory,
      favorites,
      authReady,
      isFirebaseConfigured,
      isFirebaseReady,
      isAppCheckEnabled,
      missingFirebaseEnvVars,
      firebaseInitError: firebaseInitializationError,
      redirectAuthError,
      clearRedirectAuthError: () => setRedirectAuthError(null),
      isPasswordAccount,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      changePassword,
      signOutUser,
      saveProfile,
      syncRoomWithAccount,
      changeTripStatus,
      removeTrip,
      isFavorited,
      toggleFavorite,
      enableProfileCollections,
    }),
    [
      user,
      profile,
      trips,
      roomHistory,
      favorites,
      authReady,
      isPasswordAccount,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      changePassword,
      signOutUser,
      saveProfile,
      syncRoomWithAccount,
      changeTripStatus,
      removeTrip,
      isFavorited,
      toggleFavorite,
      enableProfileCollections,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
