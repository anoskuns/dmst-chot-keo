import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  GroupPreferenceVote,
  PlaceVoteValue,
  RealtimeRoomMember,
  RealtimeRoomMessage,
  RealtimeRoomVote,
  RoomData,
  RoomPhase,
  UserRoomHistoryEntry,
} from '../types/room';
import { sanitizeDocId } from './firestoreService';

const NOOP_UNSUBSCRIBE: Unsubscribe = () => {};

/**
 * Per-(roomCode, uid) write queue so concurrent member updates (join enrollment,
 * rapid heatmap/budget clicks, swipe count updates, and tab visibility presence)
 * execute strictly in order and never race `getDoc`/`setDoc`/`updateDoc`.
 */
const memberWriteQueues = new Map<string, Promise<void>>();
const swipedCountSyncTimers = new Map<string, ReturnType<typeof setTimeout>>();
const lastRoomHistorySignatures = new Map<string, string>();
const SWIPED_COUNT_DEBOUNCE_MS = 1500;

function scheduleMemberSwipedCountSync(params: {
  roomCode: string;
  uid: string;
  displayName: string;
  photoURL: string;
  swipedCount: number;
}): void {
  const key = `${params.roomCode}:${params.uid}`;
  const existingTimer = swipedCountSyncTimers.get(key);
  if (existingTimer) {
    clearTimeout(existingTimer);
  }
  const timer = setTimeout(() => {
    swipedCountSyncTimers.delete(key);
    void upsertRealtimeRoomMember({
      roomCode: params.roomCode,
      uid: params.uid,
      displayName: params.displayName,
      photoURL: params.photoURL,
      isOnline: true,
      swipedCount: params.swipedCount,
    }).catch(() => {
      // Non-critical progress counter update; individual votes are already persisted
    });
  }, SWIPED_COUNT_DEBOUNCE_MS);
  swipedCountSyncTimers.set(key, timer);
}

function enqueueMemberWrite<T>(key: string, task: () => Promise<T>): Promise<T> {
  const prev = memberWriteQueues.get(key) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(task);
  const tail = next.then(
    () => undefined,
    () => undefined
  );
  memberWriteQueues.set(key, tail);
  void tail.finally(() => {
    if (memberWriteQueues.get(key) === tail) {
      memberWriteQueues.delete(key);
    }
  });
  return next;
}

function isFirestoreNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: unknown }).code ?? '') : '';
  const message = error instanceof Error ? error.message : String(error);
  return (
    code === 'not-found' ||
    code === 'firestore/not-found' ||
    message.includes('No document to update')
  );
}

function clampString(value: string | null | undefined, maxLen: number, fallback = ''): string {
  const cleaned = (value ?? '').trim();
  if (!cleaned) return fallback;
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen) : cleaned;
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
  return Date.now();
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_RANDOM_LENGTH = 8;

function sanitizeSlots(slots: string[] | undefined): string[] {
  if (!Array.isArray(slots)) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of slots) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 64 || seen.has(trimmed)) continue;
    seen.add(trimmed);
    cleaned.push(trimmed);
    if (cleaned.length >= 350) break;
  }
  return cleaned;
}

function sanitizeBudget(amount: number | null | undefined): number | null {
  if (amount === null || amount === undefined) return null;
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return null;
  const rounded = Math.round(amount);
  if (rounded < 0) return 0;
  if (rounded > 500_000_000) return 500_000_000;
  return rounded;
}

function createRandomRoomCode(): string {
  const bytes = new Uint8Array(ROOM_CODE_RANDOM_LENGTH);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < ROOM_CODE_RANDOM_LENGTH; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < ROOM_CODE_RANDOM_LENGTH; i++) {
    suffix += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  }
  return `CK${suffix}`;
}

/**
 * Generates a high-entropy 10-character room code (CK + 8 chars ≈ 1.1T combinations),
 * verifying against Firestore when online.
 */
export async function generateUniqueRoomCode(localCodes: string[] = []): Promise<string> {
  const taken = new Set(localCodes.map((c) => c.toUpperCase()));
  for (let attempt = 0; attempt < 6; attempt++) {
    const candidate = createRandomRoomCode();
    if (taken.has(candidate)) continue;
    if (!db) return candidate;
    try {
      const snap = await getDoc(doc(db, 'rooms', candidate));
      if (!snap.exists()) return candidate;
    } catch {
      return candidate;
    }
  }
  return createRandomRoomCode();
}

/**
 * Enrolls or updates the signed-in user's own document under rooms/{roomCode}/members/{uid}.
 * Strict self-ownership: Firestore rules enforce memberUid == request.auth.uid.
 */
export async function upsertRealtimeRoomMember(params: {
  roomCode: string;
  uid: string;
  displayName: string;
  photoURL: string;
  isOnline: boolean;
  swipedCount: number;
  availableSlots?: string[];
  hasSubmittedTime?: boolean;
  privateBudgetVnd?: number | null;
  preferenceVote?: GroupPreferenceVote | null;
}): Promise<void> {
  if (!db) return;
  const code = sanitizeDocId(params.roomCode.toUpperCase());
  const uid = sanitizeDocId(params.uid);
  const path = `rooms/${code}/members/${uid}`;
  const ref = doc(db, 'rooms', code, 'members', uid);

  const safeName = clampString(params.displayName, 80, 'Thành viên');
  const safePhoto = clampString(params.photoURL, 600, '');
  const safeSwiped = Math.max(0, Math.min(100, Math.floor(params.swipedCount)));
  const hasSlotPatch = params.availableSlots !== undefined;
  const hasBudgetPatch = params.privateBudgetVnd !== undefined;
  const safeSlots = hasSlotPatch ? sanitizeSlots(params.availableSlots) : undefined;
  const safeHasTime =
    params.hasSubmittedTime !== undefined
      ? Boolean(params.hasSubmittedTime)
      : safeSlots
        ? safeSlots.length > 0
        : undefined;
  const safeBudget = hasBudgetPatch ? sanitizeBudget(params.privateBudgetVnd) : undefined;
  const hasPrefVotePatch = params.preferenceVote !== undefined;
  const safePrefVote: GroupPreferenceVote | null | undefined = hasPrefVotePatch
    ? params.preferenceVote
      ? {
          areas: Array.from(
            new Set((params.preferenceVote.areas ?? []).map((a) => clampString(a, 80, '')))
          )
            .filter(Boolean)
            .slice(0, 5),
          categories: Array.from(
            new Set((params.preferenceVote.categories ?? []).map((c) => clampString(c, 80, '')))
          )
            .filter(Boolean)
            .slice(0, 10),
          updatedAt: Number.isFinite(params.preferenceVote.updatedAt)
            ? params.preferenceVote.updatedAt
            : Date.now(),
        }
      : null
    : undefined;

  const queueKey = `${code}:${uid}`;

  await enqueueMemberWrite(queueKey, async () => {
    const patch: Record<string, unknown> = {
      displayName: safeName,
      photoURL: safePhoto,
      isOnline: Boolean(params.isOnline),
      swipedCount: safeSwiped,
      updatedAt: serverTimestamp(),
    };
    if (safeSlots !== undefined) {
      patch.availableSlots = safeSlots;
      patch.hasSubmittedTime = Boolean(safeHasTime);
    }
    if (safeBudget !== undefined) {
      patch.privateBudgetVnd = safeBudget;
    }
    if (safePrefVote !== undefined) {
      patch.preferenceVote = safePrefVote;
    }

    try {
      // Try updateDoc directly first (1 RTT, preserves immutable `joinedAt` without read-before-write races).
      await updateDoc(ref, patch);
    } catch (updateErr) {
      const errCode =
        updateErr && typeof updateErr === 'object' && 'code' in updateErr
          ? String((updateErr as { code?: unknown }).code ?? '')
          : '';
      const mayBeMissingDoc =
        isFirestoreNotFoundError(updateErr) || errCode === 'permission-denied';

      if (mayBeMissingDoc) {
        // In Firestore Rules v2, updateDoc on a non-existent document often fails with
        // `permission-denied` (when rules inspect resource.data) instead of `not-found`.
        let docExists = false;
        if (!isFirestoreNotFoundError(updateErr)) {
          try {
            const existingSnap = await getDoc(ref);
            docExists = existingSnap.exists();
          } catch {
            docExists = true;
          }
        }

        if (!docExists) {
          try {
            const createPayload: Record<string, unknown> = {
              uid,
              roomCode: code,
              displayName: safeName,
              photoURL: safePhoto,
              isOnline: Boolean(params.isOnline),
              swipedCount: safeSwiped,
              availableSlots: safeSlots ?? [],
              hasSubmittedTime: Boolean(safeHasTime ?? false),
              privateBudgetVnd: safeBudget ?? null,
              joinedAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (safePrefVote !== undefined) {
              createPayload.preferenceVote = safePrefVote;
            }
            await setDoc(ref, createPayload);
            return;
          } catch (createErr) {
            // If another tab/device created the member doc in the exact same instant, retry updateDoc once.
            try {
              await updateDoc(ref, patch);
              return;
            } catch {
              handleFirestoreError(createErr, OperationType.WRITE, path);
            }
          }
        }
      }
      handleFirestoreError(updateErr, OperationType.WRITE, path);
    }
  });
}

/**
 * Syncs only the signed-in participant's own schedule/budget inputs under
 * rooms/{roomCode}/members/{uid}, never touching the parent room document.
 */
export async function syncRealtimeMemberInputs(params: {
  roomCode: string;
  uid: string;
  displayName: string;
  photoURL: string;
  swipedCount: number;
  availableSlots?: string[];
  hasSubmittedTime?: boolean;
  privateBudgetVnd?: number | null;
  preferenceVote?: GroupPreferenceVote | null;
}): Promise<void> {
  await upsertRealtimeRoomMember({
    ...params,
    isOnline: true,
  });
}

export async function setRealtimeMemberOnlineStatus(
  roomCode: string,
  uid: string,
  isOnline: boolean
): Promise<void> {
  if (!db) return;
  const code = sanitizeDocId(roomCode.toUpperCase());
  const safeUid = sanitizeDocId(uid);
  const ref = doc(db, 'rooms', code, 'members', safeUid);
  const queueKey = `${code}:${safeUid}`;

  await enqueueMemberWrite(queueKey, async () => {
    try {
      await updateDoc(ref, {
        isOnline: Boolean(isOnline),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-critical presence update on page hide/unmount (or member doc not yet created)
    }
  });
}

/**
 * Records a user's swipe vote under rooms/{roomCode}/votes/{placeId}_{uid}
 * and updates their swipedCount on rooms/{roomCode}/members/{uid}.
 */
export async function upsertRealtimeRoomVote(params: {
  roomCode: string;
  placeId: string;
  uid: string;
  displayName: string;
  photoURL: string;
  vote: PlaceVoteValue;
  swipedCount: number;
}): Promise<void> {
  if (!db) return;
  const code = sanitizeDocId(params.roomCode.toUpperCase());
  const safePlaceId = sanitizeDocId(params.placeId);
  const safeUid = sanitizeDocId(params.uid);
  const voteDocId = `${safePlaceId}_${safeUid}`;
  const path = `rooms/${code}/votes/${voteDocId}`;
  const voteRef = doc(db, 'rooms', code, 'votes', voteDocId);

  const safeName = clampString(params.displayName, 80, 'Thành viên');
  const safePhoto = clampString(params.photoURL, 600, '');

  try {
    await setDoc(voteRef, {
      roomCode: code,
      placeId: safePlaceId,
      uid: safeUid,
      displayName: safeName,
      photoURL: safePhoto,
      vote: params.vote === 'like' ? 'like' : 'skip',
      updatedAt: serverTimestamp(),
    });

    // Debounce member swipedCount update (1.5s) to cut swipe Firestore writes by ~50%
    scheduleMemberSwipedCountSync({
      roomCode: code,
      uid: safeUid,
      displayName: safeName,
      photoURL: safePhoto,
      swipedCount: params.swipedCount,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteRealtimeRoomVote(params: {
  roomCode: string;
  placeId: string;
  uid: string;
  displayName: string;
  photoURL: string;
  swipedCount: number;
}): Promise<void> {
  if (!db) return;
  const code = sanitizeDocId(params.roomCode.toUpperCase());
  const safePlaceId = sanitizeDocId(params.placeId);
  const safeUid = sanitizeDocId(params.uid);
  const voteDocId = `${safePlaceId}_${safeUid}`;
  const path = `rooms/${code}/votes/${voteDocId}`;

  try {
    await deleteDoc(doc(db, 'rooms', code, 'votes', voteDocId));
    scheduleMemberSwipedCountSync({
      roomCode: code,
      uid: safeUid,
      displayName: params.displayName,
      photoURL: params.photoURL,
      swipedCount: params.swipedCount,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Host-only action to remove a participant and clean up all of their votes
 * so Heatmap, Budget, and Place rankings recalculate immediately.
 */
export async function kickRealtimeRoomMember(params: {
  roomCode: string;
  targetUid: string;
}): Promise<void> {
  if (!db) return;
  const code = sanitizeDocId(params.roomCode.toUpperCase());
  const safeTargetUid = sanitizeDocId(params.targetUid);
  const memberPath = `rooms/${code}/members/${safeTargetUid}`;

  try {
    await deleteDoc(doc(db, 'rooms', code, 'members', safeTargetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, memberPath);
  }

  try {
    const votesQuery = query(
      collection(db, 'rooms', code, 'votes'),
      where('uid', '==', safeTargetUid)
    );
    const votesSnap = await getDocs(votesQuery);
    await Promise.all(votesSnap.docs.map((voteDoc) => deleteDoc(voteDoc.ref)));
  } catch (err) {
    // Non-fatal if user had no votes or cleanup partially failed
    console.warn('Could not clean up all votes for kicked member:', err);
  }
}

/**
 * Host-only update to transition room lifecycle phase ('waiting' | 'swiping' | 'completed').
 */
export async function updateRealtimeRoomPhase(
  roomCode: string,
  roomPhase: RoomPhase
): Promise<void> {
  if (!db) return;
  const code = sanitizeDocId(roomCode.toUpperCase());
  const path = `rooms/${code}`;
  try {
    await updateDoc(doc(db, 'rooms', code), {
      roomPhase,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeRealtimeRoomMembers(
  roomCode: string,
  onData: (members: RealtimeRoomMember[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db) return NOOP_UNSUBSCRIBE;
  const code = sanitizeDocId(roomCode.toUpperCase());
  const path = `rooms/${code}/members`;
  const q = query(
    collection(db, 'rooms', code, 'members'),
    where('roomCode', '==', code),
    limit(50)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: RealtimeRoomMember[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        const availableSlots = Array.isArray(d.availableSlots)
          ? sanitizeSlots(d.availableSlots as string[])
          : undefined;
        const hasSubmittedTime =
          typeof d.hasSubmittedTime === 'boolean'
            ? d.hasSubmittedTime
            : availableSlots !== undefined
              ? availableSlots.length > 0
              : undefined;
        const privateBudgetVnd =
          d.privateBudgetVnd === null
            ? null
            : typeof d.privateBudgetVnd === 'number' && Number.isFinite(d.privateBudgetVnd)
              ? sanitizeBudget(d.privateBudgetVnd)
              : undefined;

        const preferenceVote: GroupPreferenceVote | null | undefined =
          d.preferenceVote === null
            ? null
            : d.preferenceVote && typeof d.preferenceVote === 'object'
              ? {
                  areas: Array.isArray((d.preferenceVote as GroupPreferenceVote).areas)
                    ? (d.preferenceVote as GroupPreferenceVote).areas.map(String).slice(0, 5)
                    : [],
                  categories: Array.isArray((d.preferenceVote as GroupPreferenceVote).categories)
                    ? (d.preferenceVote as GroupPreferenceVote).categories.map(String).slice(0, 10)
                    : [],
                  updatedAt: Number((d.preferenceVote as GroupPreferenceVote).updatedAt) || Date.now(),
                }
              : undefined;

        return {
          uid: String(d.uid || docSnap.id),
          roomCode: String(d.roomCode || code),
          displayName: String(d.displayName || 'Thành viên'),
          photoURL: String(d.photoURL || ''),
          isOnline: Boolean(d.isOnline),
          swipedCount: typeof d.swipedCount === 'number' ? d.swipedCount : 0,
          ...(availableSlots !== undefined ? { availableSlots } : {}),
          ...(hasSubmittedTime !== undefined ? { hasSubmittedTime } : {}),
          ...(privateBudgetVnd !== undefined ? { privateBudgetVnd } : {}),
          ...(preferenceVote !== undefined ? { preferenceVote } : {}),
          joinedAtMs: timestampToMs(d.joinedAt),
          updatedAtMs: timestampToMs(d.updatedAt),
        };
      });
      list.sort((a, b) => a.joinedAtMs - b.joinedAtMs);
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

export function subscribeRealtimeRoomVotes(
  roomCode: string,
  onData: (votes: RealtimeRoomVote[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db) return NOOP_UNSUBSCRIBE;
  const code = sanitizeDocId(roomCode.toUpperCase());
  const path = `rooms/${code}/votes`;
  const q = query(
    collection(db, 'rooms', code, 'votes'),
    where('roomCode', '==', code),
    limit(500)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: RealtimeRoomVote[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          roomCode: String(d.roomCode || code),
          placeId: String(d.placeId || ''),
          uid: String(d.uid || ''),
          displayName: String(d.displayName || 'Thành viên'),
          photoURL: String(d.photoURL || ''),
          vote: d.vote === 'like' ? 'like' : 'skip',
          updatedAtMs: timestampToMs(d.updatedAt),
        };
      });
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

/**
 * Subscribes to the latest 50 realtime chat messages under rooms/{roomCode}/messages,
 * returned in chronological order (oldest -> newest).
 */
export function subscribeRealtimeRoomMessages(
  roomCode: string,
  onData: (messages: RealtimeRoomMessage[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db) return NOOP_UNSUBSCRIBE;
  const code = sanitizeDocId(roomCode.toUpperCase());
  const path = `rooms/${code}/messages`;
  const q = query(
    collection(db, 'rooms', code, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(50)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: RealtimeRoomMessage[] = snap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          return {
            id: docSnap.id,
            roomCode: String(d.roomCode || code),
            uid: String(d.uid || ''),
            displayName: String(d.displayName || 'Thành viên'),
            photoURL: String(d.photoURL || ''),
            text: String(d.text || ''),
            createdAtMs: timestampToMs(d.createdAt),
          };
        })
        .reverse();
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

/**
 * Sends a realtime chat message under rooms/{roomCode}/messages/{messageId}.
 */
export async function sendRealtimeRoomMessage(params: {
  roomCode: string;
  uid: string;
  displayName: string;
  photoURL: string;
  text: string;
}): Promise<string> {
  if (!db) {
    throw new Error('Firebase Firestore chưa sẵn sàng để gửi tin nhắn.');
  }
  const code = sanitizeDocId(params.roomCode.toUpperCase());
  const safeUid = sanitizeDocId(params.uid);
  const cleanText = clampString(params.text, 400, '');
  if (!cleanText) {
    throw new Error('Vui lòng nhập nội dung tin nhắn.');
  }

  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 10)
      : Math.random().toString(36).slice(2, 12);
  const messageId = `msg_${Date.now().toString(36)}_${rand}`;
  const path = `rooms/${code}/messages/${messageId}`;

  try {
    await setDoc(doc(db, 'rooms', code, 'messages', messageId), {
      roomCode: code,
      uid: safeUid,
      displayName: clampString(params.displayName, 80, 'Thành viên'),
      photoURL: clampString(params.photoURL, 600, ''),
      text: cleanText,
      createdAt: serverTimestamp(),
    });
    return messageId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

/**
 * Deletes a chat message (allowed for message author or room host).
 */
export async function deleteRealtimeRoomMessage(params: {
  roomCode: string;
  messageId: string;
}): Promise<void> {
  if (!db) return;
  const code = sanitizeDocId(params.roomCode.toUpperCase());
  const safeMsgId = sanitizeDocId(params.messageId);
  const path = `rooms/${code}/messages/${safeMsgId}`;
  try {
    await deleteDoc(doc(db, 'rooms', code, 'messages', safeMsgId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Persists user's room participation & match outcome to users/{uid}/roomHistory/{roomCode}.
 */
export async function upsertUserRoomHistory(params: {
  uid: string;
  room: RoomData;
  role: 'host' | 'member';
  memberCount: number;
  matchedPlaceName?: string;
  matchedPlaceMapsUrl?: string;
}): Promise<void> {
  if (!db || params.room.isDemo) return;
  const safeUid = sanitizeDocId(params.uid);
  const code = sanitizeDocId(params.room.code.toUpperCase());
  const path = `users/${safeUid}/roomHistory/${code}`;
  const ref = doc(db, 'users', safeUid, 'roomHistory', code);

  const safePhase: RoomPhase =
    params.room.roomPhase || (params.room.confirmedPlan ? 'completed' : 'swiping');
  const safeMatchedName = clampString(
    params.matchedPlaceName ||
      params.room.confirmedPlan?.selectedPlaces?.[0]?.name ||
      params.room.confirmedPlan?.placeName ||
      '',
    140,
    ''
  );
  const safeMatchedMaps = clampString(
    params.matchedPlaceMapsUrl ||
      params.room.confirmedPlan?.selectedPlaces?.[0]?.googleMapsUrl ||
      '',
    600,
    ''
  );

  const safeTitle = clampString(params.room.title, 120, 'Kèo đi chơi');
  const safeArea = clampString(params.room.area, 120, 'TP.HCM');
  const safeMemberCount = Math.max(1, Math.min(100, Math.floor(params.memberCount)));
  const historyKey = `${safeUid}:${code}`;
  const signature = `${safeTitle}|${safeArea}|${params.role}|${safePhase}|${safeMatchedName}|${safeMemberCount}`;
  if (lastRoomHistorySignatures.get(historyKey) === signature) {
    return;
  }

  try {
    const updatePayload = {
      title: safeTitle,
      area: safeArea,
      role: params.role,
      roomPhase: safePhase,
      matchedPlaceName: safeMatchedName,
      matchedPlaceMapsUrl: safeMatchedMaps,
      memberCount: safeMemberCount,
      updatedAt: serverTimestamp(),
    };
    try {
      await updateDoc(ref, updatePayload);
    } catch (updateErr) {
      if (isFirestoreNotFoundError(updateErr)) {
        await setDoc(ref, {
          uid: safeUid,
          roomCode: code,
          ...updatePayload,
          joinedAt: serverTimestamp(),
        });
      } else {
        throw updateErr;
      }
    }
    lastRoomHistorySignatures.set(historyKey, signature);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Deletes a stale entry from /users/{uid}/roomHistory/{roomCode}
 * (e.g. when the parent /rooms/{roomCode} document was deleted on Firebase).
 */
export async function deleteUserRoomHistoryEntry(
  uid: string,
  roomCode: string
): Promise<void> {
  if (!db) return;
  const safeUid = sanitizeDocId(uid);
  const safeCode = sanitizeDocId(roomCode.toUpperCase());
  try {
    await deleteDoc(doc(db, 'users', safeUid, 'roomHistory', safeCode));
  } catch {
    // Non-critical cleanup failure
  }
}

export function subscribeUserRoomHistory(
  uid: string,
  onData: (entries: UserRoomHistoryEntry[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db) return NOOP_UNSUBSCRIBE;
  const safeUid = sanitizeDocId(uid);
  const path = `users/${safeUid}/roomHistory`;
  const q = query(
    collection(db, 'users', safeUid, 'roomHistory'),
    where('uid', '==', safeUid),
    limit(50)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: UserRoomHistoryEntry[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          uid: String(d.uid || safeUid),
          roomCode: String(d.roomCode || docSnap.id),
          title: String(d.title || 'Kèo đi chơi'),
          area: String(d.area || ''),
          role: d.role === 'host' ? 'host' : 'member',
          roomPhase:
            d.roomPhase === 'waiting' || d.roomPhase === 'completed' ? d.roomPhase : 'swiping',
          matchedPlaceName: String(d.matchedPlaceName || ''),
          matchedPlaceMapsUrl: String(d.matchedPlaceMapsUrl || ''),
          memberCount: typeof d.memberCount === 'number' ? d.memberCount : 1,
          joinedAtMs: timestampToMs(d.joinedAt),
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
