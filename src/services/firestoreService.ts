import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  RoomData,
  TripRole,
  TripStatus,
  UserFavorite,
  UserProfile,
  UserTrip,
} from '../types/room';
import { normalizeRoomData } from '../data/demoData';

function clampString(value: string | null | undefined, maxLen: number, fallback = ''): string {
  const cleaned = (value ?? '').trim();
  if (!cleaned) return fallback;
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen) : cleaned;
}

export function sanitizeDocId(raw: string): string {
  const safe = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  return safe || `id-${Date.now()}`;
}

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? Date.now() : parsed;
  }
  return Date.now();
}

function detectAuthProvider(user: User): 'google' | 'password' {
  const isGoogle = user.providerData?.some((p) => p.providerId === 'google.com');
  return isGoogle ? 'google' : 'password';
}

export async function ensureUserProfile(
  user: User,
  displayNameOverride?: string
): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: user.uid,
        displayName: String(data.displayName || user.displayName || 'Bạn mới'),
        email: String(data.email || user.email || ''),
        photoURL: String(data.photoURL || ''),
        bio: String(data.bio || ''),
        authProvider: data.authProvider === 'google' ? 'google' : 'password',
        createdAtMs: timestampToMs(data.createdAt),
        updatedAtMs: timestampToMs(data.updatedAt),
      };
    }

    const fallbackName =
      displayNameOverride ||
      user.displayName ||
      (user.email ? user.email.split('@')[0] : 'Thành viên Chốt Kèo');

    const payload = {
      uid: user.uid,
      displayName: clampString(fallbackName, 80, 'Thành viên Chốt Kèo'),
      email: clampString(user.email, 160, ''),
      photoURL: clampString(user.photoURL, 600, ''),
      bio: '',
      authProvider: detectAuthProvider(user),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, payload);
    const now = Date.now();
    return {
      uid: payload.uid,
      displayName: payload.displayName,
      email: payload.email,
      photoURL: payload.photoURL,
      bio: payload.bio,
      authProvider: payload.authProvider,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileDoc(
  uid: string,
  patch: { displayName: string; photoURL: string; bio: string }
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      displayName: clampString(patch.displayName, 80, 'Thành viên Chốt Kèo'),
      photoURL: clampString(patch.photoURL, 600, ''),
      bio: clampString(patch.bio, 300, ''),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        uid,
        displayName: String(d.displayName || 'Thành viên Chốt Kèo'),
        email: String(d.email || ''),
        photoURL: String(d.photoURL || ''),
        bio: String(d.bio || ''),
        authProvider: d.authProvider === 'google' ? 'google' : 'password',
        createdAtMs: timestampToMs(d.createdAt),
        updatedAtMs: timestampToMs(d.updatedAt),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (e) {
        onError?.(e as Error);
      }
    }
  );
}

export function subscribeUserTrips(
  uid: string,
  onData: (trips: UserTrip[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/trips`;
  const q = query(collection(db, 'users', uid, 'trips'), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list: UserTrip[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          uid: String(d.uid || uid),
          roomCode: String(d.roomCode || docSnap.id),
          title: String(d.title || 'Kèo đi chơi'),
          area: String(d.area || ''),
          coverImage: String(d.coverImage || ''),
          activities: Array.isArray(d.activities) ? d.activities.map(String) : [],
          eventDate: String(d.eventDate || ''),
          memberNames: Array.isArray(d.memberNames) ? d.memberNames.map(String) : [],
          role: d.role === 'creator' ? 'creator' : 'participant',
          status:
            d.status === 'completed' || d.status === 'cancelled' ? d.status : 'upcoming',
          confirmedSlotLabel: String(d.confirmedSlotLabel || ''),
          confirmedPlaceName: String(d.confirmedPlaceName || ''),
          confirmedBudgetSummary: String(d.confirmedBudgetSummary || ''),
          createdAtMs: timestampToMs(d.createdAt),
          updatedAtMs: timestampToMs(d.updatedAt),
        };
      });
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError?.(e as Error);
      }
    }
  );
}

function buildEventDateLabel(room: RoomData): string {
  if (room.confirmedPlan?.slotLabel) {
    return clampString(room.confirmedPlan.slotLabel, 100);
  }
  if (room.days && room.days.length > 0) {
    const first = room.days[0];
    const last = room.days[room.days.length - 1];
    if (first.dateIso === last.dateIso) return clampString(first.fullLabel, 100);
    return clampString(`${first.shortDate} – ${last.shortDate}`, 100);
  }
  return 'Chưa chọn ngày';
}

export async function upsertUserTripFromRoom(
  uid: string,
  room: RoomData,
  role: TripRole,
  statusOverride?: TripStatus
): Promise<void> {
  if (room.isDemo) return;
  const tripId = sanitizeDocId(room.code);
  const path = `users/${uid}/trips/${tripId}`;
  const ref = doc(db, 'users', uid, 'trips', tripId);

  const coverImage =
    room.places.find((p) => p.id === room.confirmedPlan?.placeId)?.imageUrl ||
    room.places[0]?.imageUrl ||
    '';

  const activities = (room.activities || [room.activity]).slice(0, 6).map((a) => clampString(a, 40));
  const memberNames = room.members
    .slice(0, 20)
    .map((m) => clampString(m.nickname, 40))
    .filter(Boolean);

  const eventDate = buildEventDateLabel(room);
  const confirmedSlotLabel = clampString(room.confirmedPlan?.slotLabel, 120, '');
  const confirmedPlaceName = clampString(room.confirmedPlan?.placeName, 140, '');
  const confirmedBudgetSummary = clampString(room.confirmedPlan?.budgetSummary, 80, '');

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      if (existingData.status === 'cancelled') return;
      const nextStatus: TripStatus =
        statusOverride ||
        (existingData.status === 'completed' ? 'completed' : 'upcoming');

      await updateDoc(ref, {
        title: clampString(room.title, 120, 'Kèo đi chơi'),
        area: clampString(room.area, 120, 'TP.HCM'),
        coverImage: clampString(coverImage, 600, ''),
        activities,
        eventDate,
        memberNames,
        status: nextStatus,
        confirmedSlotLabel,
        confirmedPlaceName,
        confirmedBudgetSummary,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        roomCode: tripId,
        title: clampString(room.title, 120, 'Kèo đi chơi'),
        area: clampString(room.area, 120, 'TP.HCM'),
        coverImage: clampString(coverImage, 600, ''),
        activities,
        eventDate,
        memberNames,
        role,
        status: statusOverride || 'upcoming',
        confirmedSlotLabel,
        confirmedPlaceName,
        confirmedBudgetSummary,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserTripStatus(
  uid: string,
  tripId: string,
  status: TripStatus
): Promise<void> {
  const safeId = sanitizeDocId(tripId);
  const path = `users/${uid}/trips/${safeId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'trips', safeId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserTrip(uid: string, tripId: string): Promise<void> {
  const safeId = sanitizeDocId(tripId);
  const path = `users/${uid}/trips/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'trips', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeUserFavorites(
  uid: string,
  onData: (favorites: UserFavorite[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/favorites`;
  const q = query(collection(db, 'users', uid, 'favorites'), where('uid', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list: UserFavorite[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          uid: String(d.uid || uid),
          itemType: d.itemType === 'room' ? 'room' : 'place',
          itemId: String(d.itemId || docSnap.id),
          title: String(d.title || ''),
          subtitle: String(d.subtitle || ''),
          area: String(d.area || ''),
          imageUrl: String(d.imageUrl || ''),
          googleMapsUrl: String(d.googleMapsUrl || ''),
          roomCode: String(d.roomCode || ''),
          createdAtMs: timestampToMs(d.createdAt),
        };
      });
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError?.(e as Error);
      }
    }
  );
}

export async function addUserFavorite(
  uid: string,
  input: Omit<UserFavorite, 'id' | 'uid' | 'createdAtMs'>
): Promise<void> {
  const favId = sanitizeDocId(`${input.itemType}-${input.itemId}`);
  const path = `users/${uid}/favorites/${favId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'favorites', favId), {
      uid,
      itemType: input.itemType,
      itemId: sanitizeDocId(input.itemId),
      title: clampString(input.title, 120, 'Mục yêu thích'),
      subtitle: clampString(input.subtitle, 180, ''),
      area: clampString(input.area, 120, ''),
      imageUrl: clampString(input.imageUrl, 600, ''),
      googleMapsUrl: clampString(input.googleMapsUrl, 600, ''),
      roomCode: clampString(input.roomCode, 32, ''),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeUserFavorite(uid: string, favId: string): Promise<void> {
  const safeId = sanitizeDocId(favId);
  const path = `users/${uid}/favorites/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'favorites', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Persists a shared room document in /rooms/{roomCode} for cross-session persistence.
 */
export async function saveSharedRoomToFirestore(
  room: RoomData,
  currentUid: string
): Promise<void> {
  if (room.isDemo) return;
  const code = sanitizeDocId(room.code);
  const path = `rooms/${code}`;
  const ref = doc(db, 'rooms', code);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existingData = snap.data();
      const isOwner = existingData.ownerId === currentUid;
      if (isOwner) {
        await updateDoc(ref, {
          members: room.members.slice(0, 25),
          isLocked: Boolean(room.isLocked),
          confirmedPlan: room.confirmedPlan ?? null,
          status: room.status === 'expired' ? 'expired' : 'active',
          updatedAt: serverTimestamp(),
        });
      } else if (!existingData.isLocked && existingData.status === 'active') {
        await updateDoc(ref, {
          members: room.members.slice(0, 25),
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(ref, {
        code,
        ownerId: room.ownerId || currentUid,
        title: clampString(room.title, 120, 'Kèo đi chơi'),
        area: clampString(room.area, 120, 'TP.HCM'),
        activity: clampString(room.activity, 40, 'Ăn uống'),
        activities: (room.activities || [room.activity]).slice(0, 6),
        enableTimeStep: Boolean(room.enableTimeStep),
        features: room.features,
        days: room.days.slice(0, 14),
        places: room.places.slice(0, 16),
        members: room.members.slice(0, 25),
        isLocked: Boolean(room.isLocked),
        isDemo: false,
        status: room.status === 'expired' ? 'expired' : 'active',
        confirmedPlan: room.confirmedPlan ?? null,
        createdAtIso: clampString(room.createdAt, 64, new Date().toISOString()),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchSharedRoomFromFirestore(roomCode: string): Promise<RoomData | null> {
  const code = sanitizeDocId(roomCode.toUpperCase());
  const path = `rooms/${code}`;
  try {
    const snap = await getDoc(doc(db, 'rooms', code));
    if (!snap.exists()) return null;
    const d = snap.data();
    const raw: RoomData = {
      code: String(d.code || code),
      ownerId: String(d.ownerId || ''),
      title: String(d.title || 'Kèo đi chơi'),
      area: String(d.area || ''),
      activity: d.activity || 'Ăn uống',
      activities: Array.isArray(d.activities) ? d.activities : ['Ăn uống'],
      enableTimeStep: Boolean(d.enableTimeStep),
      features: d.features || { time: true, budget: true, places: true },
      days: Array.isArray(d.days) ? d.days : [],
      places: Array.isArray(d.places) ? d.places : [],
      members: Array.isArray(d.members) ? d.members : [],
      isLocked: Boolean(d.isLocked),
      isDemo: Boolean(d.isDemo),
      status: d.status === 'expired' ? 'expired' : 'active',
      confirmedPlan: d.confirmedPlan || null,
      createdAt: String(d.createdAtIso || new Date().toISOString()),
    };
    return normalizeRoomData(raw);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}
