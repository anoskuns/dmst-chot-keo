import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  OperationType,
  requireFirestoreDb,
} from '../lib/firebase';
import {
  RoomData,
  TripPlannerData,
  TripRole,
  TripStatus,
  UserFavorite,
  UserProfile,
  UserTrip,
} from '../types/room';
import { normalizeRoomData } from '../data/demoData';

const NOOP_UNSUBSCRIBE: Unsubscribe = () => {};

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
  if (
    typeof val === 'object' &&
    val !== null &&
    'toMillis' in val &&
    typeof (val as { toMillis: () => number }).toMillis === 'function'
  ) {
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
  const firestore = requireFirestoreDb();
  const path = `users/${user.uid}`;
  const ref = doc(firestore, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      const existingDisplayName = String(data.displayName || '').trim();
      const resolvedDisplayName =
        existingDisplayName ||
        clampString(displayNameOverride || user.displayName, 80, 'Thành viên Chốt Kèo');
      const resolvedEmail = clampString(user.email || String(data.email || ''), 160, '');
      const existingPhoto = String(data.photoURL || '').trim();
      const resolvedPhoto = clampString(existingPhoto || user.photoURL || '', 600, '');

      // Sync latest Google email/photo if missing or changed without overwriting custom nickname
      const needsSync =
        resolvedEmail !== String(data.email || '') ||
        (!existingDisplayName && Boolean(resolvedDisplayName)) ||
        (!existingPhoto && Boolean(resolvedPhoto));

      if (needsSync) {
        await updateDoc(ref, {
          displayName: resolvedDisplayName,
          email: resolvedEmail,
          photoURL: resolvedPhoto,
          updatedAt: serverTimestamp(),
        });
      }

      return {
        uid: user.uid,
        displayName: resolvedDisplayName,
        email: resolvedEmail,
        photoURL: resolvedPhoto,
        bio: String(data.bio || ''),
        authProvider: data.authProvider === 'google' ? 'google' : 'password',
        createdAtMs: timestampToMs(data.createdAt),
        updatedAtMs: needsSync ? Date.now() : timestampToMs(data.updatedAt),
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
  const firestore = requireFirestoreDb();
  const path = `users/${uid}`;
  const ref = doc(firestore, 'users', uid);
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
  if (!db) return NOOP_UNSUBSCRIBE;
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
  if (!db) return NOOP_UNSUBSCRIBE;
  const path = `users/${uid}/trips`;
  const q = query(collection(db, 'users', uid, 'trips'), where('uid', '==', uid), limit(50));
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
          hasTripPlanner: Boolean(d.hasTripPlanner),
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
  if (room.isDemo || !db) return;
  const firestore = db;
  const tripId = sanitizeDocId(room.code);
  const path = `users/${uid}/trips/${tripId}`;
  const ref = doc(firestore, 'users', uid, 'trips', tripId);

  const primaryPlaceId =
    room.confirmedPlan?.selectedPlaces?.[0]?.id || room.confirmedPlan?.placeId;
  const coverImage =
    room.places.find((p) => p.id === primaryPlaceId)?.imageUrl ||
    room.places[0]?.imageUrl ||
    '';

  const activities = (room.activities || [room.activity]).slice(0, 6).map((a) => clampString(a, 40));
  const memberNames = room.members
    .slice(0, 20)
    .map((m) => clampString(m.nickname, 40))
    .filter(Boolean);

  const eventDate = buildEventDateLabel(room);
  const confirmedSlotLabel = clampString(
    room.confirmedPlan?.selectedSlots?.length
      ? room.confirmedPlan.selectedSlots.map((s) => s.label).join(' & ')
      : room.confirmedPlan?.slotLabel,
    120,
    ''
  );
  const confirmedPlaceName = clampString(
    room.confirmedPlan?.selectedPlaces?.length
      ? room.confirmedPlan.selectedPlaces.map((p) => p.name).join(' & ')
      : room.confirmedPlan?.placeName,
    140,
    ''
  );
  const confirmedBudgetSummary = clampString(room.confirmedPlan?.budgetSummary, 80, '');
  const hasTripPlanner = Boolean(room.enableTripPlanner);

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
        hasTripPlanner,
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
        hasTripPlanner,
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
  const firestore = requireFirestoreDb();
  const safeId = sanitizeDocId(tripId);
  const path = `users/${uid}/trips/${safeId}`;
  try {
    await updateDoc(doc(firestore, 'users', uid, 'trips', safeId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserTrip(uid: string, tripId: string): Promise<void> {
  const firestore = requireFirestoreDb();
  const safeId = sanitizeDocId(tripId);
  const path = `users/${uid}/trips/${safeId}`;
  try {
    await deleteDoc(doc(firestore, 'users', uid, 'trips', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeUserFavorites(
  uid: string,
  onData: (favorites: UserFavorite[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db) return NOOP_UNSUBSCRIBE;
  const path = `users/${uid}/favorites`;
  const q = query(collection(db, 'users', uid, 'favorites'), where('uid', '==', uid), limit(50));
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
  const firestore = requireFirestoreDb();
  const favId = sanitizeDocId(`${input.itemType}-${input.itemId}`);
  const path = `users/${uid}/favorites/${favId}`;
  try {
    await setDoc(doc(firestore, 'users', uid, 'favorites', favId), {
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
  const firestore = requireFirestoreDb();
  const safeId = sanitizeDocId(favId);
  const path = `users/${uid}/favorites/${safeId}`;
  try {
    await deleteDoc(doc(firestore, 'users', uid, 'favorites', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function sanitizeTripPlannerForFirestore(
  tp: TripPlannerData | null | undefined
): TripPlannerData | null {
  if (!tp) return null;
  const cleaned: TripPlannerData = {
    initializedAt: clampString(tp.initializedAt, 64, new Date().toISOString()),
    tripTitle: clampString(tp.tripTitle, 140, 'Chuyến đi nhóm'),
    area: clampString(tp.area, 120, 'TP.HCM'),
    departureDateIso: clampString(tp.departureDateIso, 32, '2026-12-04'),
    numDays: Math.max(1, Math.min(14, Math.round(tp.numDays || 1))),
    inheritedPerPersonBudgetVnd:
      typeof tp.inheritedPerPersonBudgetVnd === 'number'
        ? tp.inheritedPerPersonBudgetVnd
        : null,
    inheritedBudgetLabel: tp.inheritedBudgetLabel
      ? clampString(tp.inheritedBudgetLabel, 100)
      : null,
    inheritedGroupTotalVnd:
      typeof tp.inheritedGroupTotalVnd === 'number' ? tp.inheritedGroupTotalVnd : null,
    inheritedBudgetSubmittedCount:
      typeof tp.inheritedBudgetSubmittedCount === 'number'
        ? Math.max(0, Math.min(25, Math.round(tp.inheritedBudgetSubmittedCount)))
        : null,
    isFinalized: Boolean(tp.isFinalized),
    placePool: (tp.placePool || []).slice(0, 40),
    itinerary: (tp.itinerary || []).slice(0, 120),
    packingList: (tp.packingList || []).slice(0, 120),
    expenses: (tp.expenses || []).slice(0, 120),
    tasks: (tp.tasks || []).slice(0, 100),
    proposals: (tp.proposals || []).slice(0, 60),
    updatedAt: clampString(tp.updatedAt, 64, new Date().toISOString()),
  };
  if (tp.finalizedAt) cleaned.finalizedAt = clampString(tp.finalizedAt, 64);
  if (tp.finalizedBy) cleaned.finalizedBy = clampString(tp.finalizedBy, 80);
  // Strip any undefined fields nested inside array entries so Firestore accepts the map cleanly
  return JSON.parse(JSON.stringify(cleaned)) as TripPlannerData;
}

function hydrateSharedRoomDoc(d: Record<string, unknown>, fallbackCode: string): RoomData {
  const resolvedCode = String(d.roomCode || d.code || fallbackCode);
  const resolvedHostId = String(d.hostId || d.ownerId || '');
  const raw: RoomData = {
    code: resolvedCode,
    roomCode: resolvedCode,
    ownerId: resolvedHostId,
    hostId: resolvedHostId,
    title: String(d.title || 'Kèo đi chơi'),
    area: String(d.area || ''),
    filters: (d.filters as RoomData['filters']) || undefined,
    placeIds: Array.isArray(d.placeIds) ? d.placeIds.map(String) : undefined,
    roomPhase:
      d.roomPhase === 'waiting' || d.roomPhase === 'swiping' || d.roomPhase === 'completed'
        ? d.roomPhase
        : d.confirmedPlan
          ? 'completed'
          : 'swiping',
    activity: (d.activity as RoomData['activity']) || 'Ăn uống',
    activities: Array.isArray(d.activities)
      ? (d.activities as RoomData['activities'])
      : ['Ăn uống'],
    selectionMode: d.selectionMode === 'group_vote' ? 'group_vote' : 'preset',
    preferenceVotingStatus:
      d.preferenceVotingStatus === 'open' || d.preferenceVotingStatus === 'locked'
        ? d.preferenceVotingStatus
        : d.selectionMode === 'group_vote'
          ? 'open'
          : 'locked',
    enableTimeStep: Boolean(d.enableTimeStep),
    enableTripPlanner: Boolean(d.enableTripPlanner),
    features: (d.features as RoomData['features']) || { time: true, budget: true, places: true },
    days: Array.isArray(d.days) ? (d.days as RoomData['days']) : [],
    useTimeSlots: typeof d.useTimeSlots === 'boolean' ? d.useTimeSlots : undefined,
    timeSlots: Array.isArray(d.timeSlots) ? (d.timeSlots as RoomData['timeSlots']) : undefined,
    places: Array.isArray(d.places) ? (d.places as RoomData['places']) : [],
    members: Array.isArray(d.members) ? (d.members as RoomData['members']) : [],
    isLocked: Boolean(d.isLocked),
    isDemo: Boolean(d.isDemo),
    status: d.status === 'expired' ? 'expired' : 'active',
    confirmedPlan: (d.confirmedPlan as RoomData['confirmedPlan']) || null,
    tripPlanner: (d.tripPlanner as TripPlannerData | null) || null,
    createdAt: String(d.createdAtIso || new Date().toISOString()),
  };
  return normalizeRoomData(raw);
}

/**
 * Persists a shared room document in /rooms/{roomCode} for cross-session persistence.
 */
export async function saveSharedRoomToFirestore(
  room: RoomData,
  currentUid: string,
  syncScope: 'all' | 'planner' = 'all'
): Promise<void> {
  if (room.isDemo) return;
  if (!db) {
    throw new Error('Firebase Firestore chưa sẵn sàng để đồng bộ phòng.');
  }
  const firestore = db;
  const code = sanitizeDocId(room.code);
  const path = `rooms/${code}`;
  const ref = doc(firestore, 'rooms', code);
  const safeTripPlanner = sanitizeTripPlannerForFirestore(room.tripPlanner);
  const safeConfirmedPlan = room.confirmedPlan
    ? (JSON.parse(JSON.stringify(room.confirmedPlan)) as RoomData['confirmedPlan'])
    : null;
  const safeMembers = JSON.parse(JSON.stringify(room.members.slice(0, 25))) as RoomData['members'];

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existingData = snap.data();
      const isOwner = existingData.ownerId === currentUid;
      if (isOwner) {
        if (syncScope === 'planner') {
          await updateDoc(ref, {
            tripPlanner: safeTripPlanner,
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            members: safeMembers,
            isLocked: Boolean(room.isLocked),
            confirmedPlan: safeConfirmedPlan,
            status: room.status === 'expired' ? 'expired' : 'active',
            roomPhase: room.roomPhase || (room.confirmedPlan ? 'completed' : 'swiping'),
            tripPlanner: safeTripPlanner,
            updatedAt: serverTimestamp(),
          });
        }
      } else if (
        syncScope === 'planner' &&
        existingData.status === 'active' &&
        existingData.enableTripPlanner === true &&
        existingData.tripPlanner != null &&
        safeTripPlanner != null
      ) {
        await updateDoc(ref, {
          tripPlanner: safeTripPlanner,
          updatedAt: serverTimestamp(),
        });
      }
      // Note (P0-01): Non-owner participants never overwrite `/rooms/{code}.members`.
      // Their schedule, budget, presence, and votes live strictly in
      // `/rooms/{code}/members/{uid}` and `/rooms/{code}/votes/{placeId}_{uid}`.
    } else {
      const safePlaces = JSON.parse(
        JSON.stringify(room.places.slice(0, 60))
      ) as RoomData['places'];
      const safePlaceIds = (
        room.placeIds && room.placeIds.length > 0
          ? room.placeIds
          : safePlaces.map((p) => p.supabasePlaceId || p.id)
      ).slice(0, 60);
      // Enforce creator identity on room creation
      const safeHostId = currentUid;
      const safeFilters = room.filters
        ? (JSON.parse(JSON.stringify(room.filters)) as RoomData['filters'])
        : {
            area: clampString(room.area, 120, 'TP.HCM'),
            categories: (room.activities || [room.activity]).slice(0, 15),
          };
      const safeDays = JSON.parse(JSON.stringify(room.days.slice(0, 35))) as RoomData['days'];
      const safeUseTimeSlots = typeof room.useTimeSlots === 'boolean' ? room.useTimeSlots : true;
      const safeTimeSlots =
        Array.isArray(room.timeSlots) && room.timeSlots.length > 0
          ? (JSON.parse(JSON.stringify(room.timeSlots.slice(0, 12))) as RoomData['timeSlots'])
          : undefined;
      const safeFeatures = {
        time: Boolean(room.features?.time),
        budget: Boolean(room.features?.budget),
        places: Boolean(room.features?.places),
      };

      const createPayload: Record<string, unknown> = {
        code,
        roomCode: code,
        ownerId: safeHostId,
        hostId: safeHostId,
        title: clampString(room.title, 120, 'Kèo đi chơi'),
        area: clampString(room.area, 120, 'TP.HCM'),
        filters: safeFilters,
        placeIds: safePlaceIds,
        roomPhase: room.roomPhase || 'waiting',
        activity: clampString(room.activity, 80, 'Ăn uống'),
        activities: (room.activities || [room.activity]).slice(0, 15),
        selectionMode: room.selectionMode === 'group_vote' ? 'group_vote' : 'preset',
        preferenceVotingStatus:
          room.selectionMode === 'group_vote'
            ? room.preferenceVotingStatus === 'locked'
              ? 'locked'
              : 'open'
            : 'locked',
        enableTimeStep: Boolean(room.enableTimeStep),
        enableTripPlanner: Boolean(room.enableTripPlanner),
        features: safeFeatures,
        days: safeDays,
        useTimeSlots: safeUseTimeSlots,
        places: safePlaces,
        members: safeMembers.slice(0, 1),
        isLocked: Boolean(room.isLocked),
        isDemo: false,
        status: room.status === 'expired' ? 'expired' : 'active',
        confirmedPlan: safeConfirmedPlan,
        tripPlanner: safeTripPlanner,
        createdAtIso: clampString(room.createdAt, 64, new Date().toISOString()),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (safeTimeSlots) {
        createPayload.timeSlots = safeTimeSlots;
      }

      await setDoc(ref, createPayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateSharedRoomPreferences(
  room: RoomData,
  currentUid: string
): Promise<void> {
  if (room.isDemo || !db) return;
  if (room.ownerId && room.ownerId !== currentUid && room.hostId !== currentUid) return;
  const code = sanitizeDocId(room.code);
  const path = `rooms/${code}`;
  const ref = doc(db, 'rooms', code);
  const safePlaces = JSON.parse(JSON.stringify(room.places.slice(0, 60))) as RoomData['places'];
  try {
    await updateDoc(ref, {
      area: clampString(room.area, 120, 'TP.HCM'),
      activity: clampString(room.activity, 80, 'Ăn uống'),
      activities: (room.activities || [room.activity]).slice(0, 15),
      places: safePlaces,
      preferenceVotingStatus: room.preferenceVotingStatus === 'locked' ? 'locked' : 'open',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchSharedRoomFromFirestore(roomCode: string): Promise<RoomData | null> {
  if (!db) return null;
  const code = sanitizeDocId(roomCode.toUpperCase());
  const path = `rooms/${code}`;
  try {
    const snap = await getDoc(doc(db, 'rooms', code));
    if (!snap.exists()) return null;
    return hydrateSharedRoomDoc(snap.data(), code);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeSharedRoomFromFirestore(
  roomCode: string,
  onData: (room: RoomData | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db) return NOOP_UNSUBSCRIBE;
  const code = sanitizeDocId(roomCode.toUpperCase());
  const path = `rooms/${code}`;
  return onSnapshot(
    doc(db, 'rooms', code),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(hydrateSharedRoomDoc(snap.data(), code));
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
