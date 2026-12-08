import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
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
import { subscribeUserRoomHistory } from '../services/realtimeRoomService';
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
      return 'Địa chỉ email không hợp lệ.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Email hoặc mật khẩu chưa chính xác.';
    case 'auth/email-already-in-use':
      return 'Email này đã được đăng ký. Hãy chuyển sang đăng nhập.';
    case 'auth/weak-password':
      return 'Mật khẩu quá yếu. Vui lòng nhập ít nhất 6 ký tự.';
    case 'auth/too-many-requests':
      return 'Bạn thao tác quá nhiều lần. Vui lòng thử lại sau ít phút.';
    case 'auth/popup-closed-by-user':
      return 'Cửa sổ đăng nhập Google đã bị đóng trước khi hoàn tất.';
    case 'auth/popup-blocked':
      return 'Trình duyệt đã chặn cửa sổ bật lên. Đang chuyển sang đăng nhập trực tiếp...';
    case 'auth/unauthorized-domain':
      return 'Tên miền hiện tại chưa được cấp phép trong Firebase Console (Authentication → Settings → Authorized domains).';
    case 'auth/operation-not-allowed':
      return 'Đăng nhập Google chưa được bật trong Firebase Console (Authentication → Sign-in method).';
    case 'auth/requires-recent-login':
      return 'Vui lòng đăng xuất và đăng nhập lại trước khi thực hiện thao tác này.';
    case 'auth/network-request-failed':
      return 'Mất kết nối mạng. Vui lòng kiểm tra Internet và thử lại.';
    default:
      return error instanceof Error ? error.message : 'Có lỗi xảy ra khi xác thực. Vui lòng thử lại.';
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
    syncScope?: 'all' | 'planner'
  ) => Promise<void>;
  changeTripStatus: (tripId: string, status: TripStatus) => Promise<void>;
  removeTrip: (tripId: string) => Promise<void>;
  isFavorited: (itemType: 'room' | 'place', itemId: string) => boolean;
  toggleFavorite: (input: Omit<UserFavorite, 'id' | 'uid' | 'createdAtMs'>) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [trips, setTrips] = useState<UserTrip[]>([]);
  const [roomHistory, setRoomHistory] = useState<UserRoomHistoryEntry[]>([]);
  const [favorites, setFavorites] = useState<UserFavorite[]>([]);
  const [authReady, setAuthReady] = useState(!isFirebaseReady);

  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      setUser(null);
      return;
    }

    let cancelled = false;

    // Complete mobile / in-app browser Google redirect sign-in if returning from Google OAuth
    void getRedirectResult(auth)
      .then((result) => {
        if (!cancelled && result?.user) {
          void ensureUserProfile(result.user).catch(() => {
            // Handled via onAuthStateChanged subscription
          });
        }
      })
      .catch(() => {
        // Ignore redirect resolution errors when no redirect flow occurred
      });

    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      if (cancelled) return;
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProfile(null);
        setTrips([]);
        setRoomHistory([]);
        setFavorites([]);
      }
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!authReady || !user || !isFirebaseReady) return;
    let active = true;
    let unsubProfile: (() => void) | null = null;
    let unsubTrips: (() => void) | null = null;
    let unsubHistory: (() => void) | null = null;
    let unsubFavs: (() => void) | null = null;

    ensureUserProfile(user)
      .then((initialProfile) => {
        if (!active) return;
        setProfile(initialProfile);
        unsubProfile = subscribeUserProfile(user.uid, (next) => {
          if (active && next) setProfile(next);
        });
        unsubTrips = subscribeUserTrips(user.uid, (next) => {
          if (active) setTrips(next);
        });
        unsubHistory = subscribeUserRoomHistory(
          user.uid,
          (next) => {
            if (active) setRoomHistory(next);
          },
          () => {
            // Silently ignore if rules/index not yet deployed
          }
        );
        unsubFavs = subscribeUserFavorites(user.uid, (next) => {
          if (active) setFavorites(next);
        });
      })
      .catch((err) => {
        console.error('Failed to initialize user profile:', err);
      });

    return () => {
      active = false;
      unsubProfile?.();
      unsubTrips?.();
      unsubHistory?.();
      unsubFavs?.();
    };
  }, [authReady, user]);

  const signInWithGoogle = useCallback(
    async (options?: { preferRedirect?: boolean }): Promise<'popup' | 'redirect'> => {
      if (!auth || !googleProvider) {
        throw new Error(
          'Firebase chưa được cấu hình. Vui lòng thiết lập các biến VITE_FIREBASE_* trong Secrets.'
        );
      }

      if (options?.preferRedirect || isRestrictedInAppBrowser()) {
        await signInWithRedirect(auth, googleProvider);
        return 'redirect';
      }

      try {
        const cred = await signInWithPopup(auth, googleProvider);
        await ensureUserProfile(cred.user);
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
          await signInWithRedirect(auth, googleProvider);
          return 'redirect';
        }
        throw err;
      }
    },
    []
  );

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    if (!auth) throw new Error('Firebase chưa được cấu hình.');
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    await ensureUserProfile(cred.user);
  }, []);

  const signUpWithEmail = useCallback(
    async (displayName: string, email: string, password: string) => {
      if (!auth) throw new Error('Firebase chưa được cấu hình.');
      const cleanName = displayName.trim();
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (cleanName) {
        await updateProfile(cred.user, { displayName: cleanName });
      }
      await ensureUserProfile(cred.user, cleanName);
    },
    []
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
    async (room: RoomData, explicitRole?: TripRole, syncScope: 'all' | 'planner' = 'all') => {
      if (!auth || !isFirebaseReady) return;
      const currentUser = auth.currentUser;
      if (!currentUser || room.isDemo) return;
      try {
        await ensureUserProfile(currentUser);
        const existingTrip = trips.find((t) => t.roomCode === sanitizeDocId(room.code));
        const inferredRole: TripRole =
          explicitRole ||
          existingTrip?.role ||
          (room.ownerId === currentUser.uid ? 'creator' : 'participant');

        await Promise.all([
          saveSharedRoomToFirestore(room, currentUser.uid, syncScope),
          upsertUserTripFromRoom(currentUser.uid, room, inferredRole),
        ]);
      } catch (err) {
        console.error('Could not sync room to Firestore:', err);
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
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
