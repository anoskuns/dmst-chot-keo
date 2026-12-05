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
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  User,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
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
import {
  RoomData,
  TripRole,
  TripStatus,
  UserFavorite,
  UserProfile,
  UserTrip,
} from '../types/room';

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
      return 'Email này đã được đăng ký. Hãy chuyển sang tab Đăng nhập.';
    case 'auth/weak-password':
      return 'Mật khẩu quá yếu. Vui lòng nhập ít nhất 6 ký tự.';
    case 'auth/too-many-requests':
      return 'Bạn thao tác quá nhiều lần. Vui lòng thử lại sau ít phút.';
    case 'auth/popup-closed-by-user':
      return 'Cửa sổ đăng nhập Google đã bị đóng trước khi hoàn tất.';
    case 'auth/popup-blocked':
      return 'Trình duyệt đã chặn cửa sổ bật lên. Hãy cho phép popup để đăng nhập Google.';
    case 'auth/operation-not-allowed':
      return 'Phương thức đăng nhập Email/Mật khẩu chưa được bật trong Firebase Console (Authentication → Sign-in method).';
    case 'auth/requires-recent-login':
      return 'Vui lòng đăng xuất và đăng nhập lại trước khi đổi mật khẩu.';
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
  favorites: UserFavorite[];
  authReady: boolean;
  isPasswordAccount: boolean;
  signInWithGoogle: () => Promise<void>;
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
  const [favorites, setFavorites] = useState<UserFavorite[]>([]);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProfile(null);
        setTrips([]);
        setFavorites([]);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    let active = true;
    let unsubProfile: (() => void) | null = null;
    let unsubTrips: (() => void) | null = null;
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
      unsubFavs?.();
    };
  }, [authReady, user]);

  const signInWithGoogle = useCallback(async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    await ensureUserProfile(cred.user);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    await ensureUserProfile(cred.user);
  }, []);

  const signUpWithEmail = useCallback(
    async (displayName: string, email: string, password: string) => {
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
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const currentUser = auth.currentUser;
    if (!currentUser || !currentUser.email) {
      throw new Error('Bạn chưa đăng nhập bằng tài khoản email.');
    }
    const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
    await reauthenticateWithCredential(currentUser, credential);
    await updatePassword(currentUser, newPassword);
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  const saveProfile = useCallback(
    async (patch: { displayName: string; photoURL: string; bio: string }) => {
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
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    await updateUserTripStatus(currentUser.uid, tripId, status);
  }, []);

  const removeTrip = useCallback(async (tripId: string) => {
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
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error('Vui lòng đăng nhập để lưu yêu thích.');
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
    }),
    [
      user,
      profile,
      trips,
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
