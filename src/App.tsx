import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { CreateRoomView } from './components/CreateRoomView';
import { Footer } from './components/Footer';
import { GoogleAuthGate } from './components/GoogleAuthGate';
import { HomeView } from './components/HomeView';
import { JoinRoomView } from './components/JoinRoomView';
import { ProfileView } from './components/ProfileView';
import { MatchedLiker, RealtimeMatchModal } from './components/RealtimeMatchModal';
import { RoomWorkspace } from './components/RoomWorkspace';
import { ShareRoomModal } from './components/ShareRoomModal';
import { SoloView } from './components/SoloView';
import { TopBar } from './components/TopBar';
import { useAuth } from './contexts/AuthContext';
import {
  buildPlacesForCustomRoom,
  createDemoRoom,
  createExpiredSampleRoom,
  DEMO_ROOM_CODE,
  EXPIRED_ROOM_CODE,
  normalizeRoomData,
} from './data/demoData';
import {
  fetchSharedRoomFromFirestore,
  subscribeSharedRoomFromFirestore,
} from './services/firestoreService';
import {
  fetchPublicCatalog,
  PublicCatalogData,
  selectCatalogPlacesForRoom,
} from './services/publicCatalogService';
import {
  deleteRealtimeRoomVote,
  generateUniqueRoomCode,
  setRealtimeMemberOnlineStatus,
  subscribeRealtimeRoomMembers,
  subscribeRealtimeRoomVotes,
  updateRealtimeRoomPhase,
  upsertRealtimeRoomMember,
  upsertRealtimeRoomVote,
  upsertUserRoomHistory,
} from './services/realtimeRoomService';
import {
  ActivityType,
  AppView,
  ConfirmedPlan,
  MemberRecord,
  PlaceVoteValue,
  PlannerTabId,
  ProfileTabId,
  RealtimeRoomMember,
  RealtimeRoomVote,
  RoomData,
  RoomFeatures,
  RoomFilters,
  TripPlannerData,
} from './types/room';
import { buildRoomDays, getEnabledSteps } from './utils/calculations';
import { initializeTripPlannerFromRoom } from './utils/tripPlanner';

const STORAGE_KEY = 'chotkeo_prototype_rooms_v1';
const PENDING_AUTH_ACTION_KEY = 'chotkeo_pending_auth_action_v1';

type PendingAuthAction =
  | { kind: 'create' }
  | { kind: 'join-invite'; roomCode: string };

function isSampleRoomCode(code: string | undefined): boolean {
  if (!code) return false;
  const upper = code.trim().toUpperCase();
  return upper === DEMO_ROOM_CODE || upper === EXPIRED_ROOM_CODE;
}

function parseRoomCodeFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const pathMatch = window.location.pathname.match(/^\/room\/([a-zA-Z0-9_-]{2,32})\/?$/i);
  if (pathMatch?.[1]) {
    return decodeURIComponent(pathMatch[1]).trim().toUpperCase();
  }
  const params = new URLSearchParams(window.location.search);
  const roomParam = params.get('room')?.trim().toUpperCase();
  return roomParam || null;
}

function savePendingAuthAction(action: PendingAuthAction | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!action) {
      window.sessionStorage.removeItem(PENDING_AUTH_ACTION_KEY);
    } else {
      window.sessionStorage.setItem(PENDING_AUTH_ACTION_KEY, JSON.stringify(action));
    }
  } catch {
    // Ignore storage quota issues
  }
}

function consumePendingAuthAction(): PendingAuthAction | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_AUTH_ACTION_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(PENDING_AUTH_ACTION_KEY);
    const parsed = JSON.parse(raw) as PendingAuthAction;
    if (parsed && parsed.kind === 'create') return { kind: 'create' };
    if (parsed && parsed.kind === 'join-invite' && typeof parsed.roomCode === 'string' && parsed.roomCode) {
      return { kind: 'join-invite', roomCode: parsed.roomCode.toUpperCase() };
    }
    return null;
  } catch {
    return null;
  }
}

function getInitialRooms(): Record<string, RoomData> {
  const defaults: Record<string, RoomData> = {
    [DEMO_ROOM_CODE]: createDemoRoom(),
    [EXPIRED_ROOM_CODE]: createExpiredSampleRoom(),
  };

  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, RoomData>;
    const normalized: Record<string, RoomData> = { ...defaults };
    for (const [code, room] of Object.entries(parsed)) {
      if (room && typeof room === 'object') {
        normalized[code] = normalizeRoomData(room);
      }
    }
    return normalized;
  } catch {
    return defaults;
  }
}

interface AuthModalState {
  open: boolean;
  reason?: string;
  afterAuthAction?: () => void;
}

export default function App() {
  const { user, profile, authReady, syncRoomWithAccount } = useAuth();
  const [rooms, setRooms] = useState<Record<string, RoomData>>(() => getInitialRooms());
  const roomsRef = useRef<Record<string, RoomData>>(rooms);
  roomsRef.current = rooms;

  const plannerSyncTimerRef = useRef<number | null>(null);
  const publicCatalogRef = useRef<PublicCatalogData | null>(null);
  const [publicCatalog, setPublicCatalog] = useState<PublicCatalogData | null>(null);

  useEffect(() => {
    void fetchPublicCatalog().then((data) => {
      if (data) {
        publicCatalogRef.current = data;
        setPublicCatalog(data);
      }
    });
  }, []);

  const [activeMemberByRoom, setActiveMemberByRoom] = useState<Record<string, string>>({});
  const [view, setView] = useState<AppView>(() => {
    const initialRoomCode = parseRoomCodeFromLocation();
    if (initialRoomCode) {
      return { kind: 'join', prefillCode: initialRoomCode };
    }
    return { kind: 'home' };
  });
  const [showShareModal, setShowShareModal] = useState(false);
  const [authModal, setAuthModal] = useState<AuthModalState>({ open: false });
  const [realtimeMembers, setRealtimeMembers] = useState<RealtimeRoomMember[]>([]);
  const [realtimeVotes, setRealtimeVotes] = useState<RealtimeRoomVote[]>([]);
  const [activeMatchPlaceId, setActiveMatchPlaceId] = useState<string | null>(null);
  const [isAutoJoiningRoom, setIsAutoJoiningRoom] = useState(false);

  const dismissedMatchKeysRef = useRef<Set<string>>(new Set());
  const autoJoinAttemptedRef = useRef<string | null>(null);

  // Resume pending Create Room / Invite Link action seamlessly after Google Redirect Sign-In
  useEffect(() => {
    if (!authReady || !user) return;
    const pending = consumePendingAuthAction();
    if (!pending) return;
    if (pending.kind === 'create') {
      setView({ kind: 'create' });
    } else if (pending.kind === 'join-invite') {
      setView({ kind: 'join', prefillCode: pending.roomCode });
    }
  }, [authReady, user]);

  // Persist pending action while user is viewing an auth-gated screen so redirect login returns cleanly
  useEffect(() => {
    if (!authReady || user) return;
    if (view.kind === 'create') {
      savePendingAuthAction({ kind: 'create' });
    } else if (view.kind === 'join' && view.prefillCode && !isSampleRoomCode(view.prefillCode)) {
      savePendingAuthAction({ kind: 'join-invite', roomCode: view.prefillCode.toUpperCase() });
    }
  }, [authReady, user, view]);

  // Persist rooms in browser sessionStorage so guests work seamlessly without sign-in
  useEffect(() => {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(rooms));
    } catch {
      // Ignore storage quota issues
    }
  }, [rooms]);

  // Clear pending debounced planner sync on unmount
  useEffect(() => {
    return () => {
      if (plannerSyncTimerRef.current !== null) {
        window.clearTimeout(plannerSyncTimerRef.current);
      }
    };
  }, []);

  // Scroll to top cleanly when switching main views or room steps
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [view.kind, view.kind === 'room' ? view.step : null]);

  const rawActiveRoom = view.kind === 'room' ? rooms[view.roomCode] || null : null;
  const activeNonDemoRoomCode =
    view.kind === 'room' && rawActiveRoom && !rawActiveRoom.isDemo ? rawActiveRoom.code : null;

  // Keep browser URL synced to /room/:roomCode for non-demo rooms so F5 refresh restores room state
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const currentPath = window.location.pathname;
    if (currentPath.startsWith('/admin')) return;

    if (view.kind === 'room' && rawActiveRoom && !rawActiveRoom.isDemo) {
      const targetPath = `/room/${encodeURIComponent(rawActiveRoom.code)}`;
      if (currentPath !== targetPath || window.location.search) {
        window.history.replaceState({}, '', targetPath);
      }
    } else if (
      view.kind === 'home' ||
      view.kind === 'solo' ||
      view.kind === 'create' ||
      view.kind === 'profile'
    ) {
      if (currentPath.startsWith('/room/') || window.location.search.includes('room=')) {
        window.history.replaceState({}, '', '/');
      }
    }
  }, [view.kind, rawActiveRoom]);

  // Merge Firestore realtime subcollections (members & votes) over the active non-demo room
  // so simultaneous swipes never overwrite each other and F5 reload restores exact progress.
  const activeRoom = useMemo<RoomData | null>(() => {
    if (!rawActiveRoom) return null;
    if (rawActiveRoom.isDemo) return rawActiveRoom;
    if (
      realtimeMembers.length === 0 &&
      realtimeVotes.length === 0 &&
      (!publicCatalog || publicCatalog.places.length === 0)
    ) {
      return rawActiveRoom;
    }

    const votesByUid = new Map<string, Record<string, PlaceVoteValue>>();
    for (const v of realtimeVotes) {
      if (v.roomCode.toUpperCase() !== rawActiveRoom.code.toUpperCase()) continue;
      const existing = votesByUid.get(v.uid) ?? {};
      existing[v.placeId] = v.vote;
      votesByUid.set(v.uid, existing);
    }

    const rtMemberByUid = new Map<string, RealtimeRoomMember>();
    for (const rm of realtimeMembers) {
      if (rm.roomCode.toUpperCase() !== rawActiveRoom.code.toUpperCase()) continue;
      rtMemberByUid.set(rm.uid, rm);
    }

    const seenUids = new Set<string>();
    const mergedMembers: MemberRecord[] = rawActiveRoom.members.map((member) => {
      const uid = member.userId;
      if (!uid) return member;
      seenUids.add(uid);
      const rtMember = rtMemberByUid.get(uid);
      const rtVotes = votesByUid.get(uid);
      if (!rtMember && !rtVotes) return member;
      return {
        ...member,
        nickname: rtMember?.displayName || member.nickname,
        photoURL: rtMember?.photoURL || member.photoURL,
        isOnline: rtMember ? rtMember.isOnline : member.isOnline,
        placeVotes: rtVotes ? { ...member.placeVotes, ...rtVotes } : member.placeVotes,
      };
    });

    for (const rm of realtimeMembers) {
      if (rm.roomCode.toUpperCase() !== rawActiveRoom.code.toUpperCase()) continue;
      if (seenUids.has(rm.uid)) continue;
      seenUids.add(rm.uid);
      mergedMembers.push({
        id: `rt-${rm.uid}`,
        userId: rm.uid,
        nickname: rm.displayName,
        photoURL: rm.photoURL,
        isOnline: rm.isOnline,
        isHost: rm.uid === rawActiveRoom.hostId || rm.uid === rawActiveRoom.ownerId,
        joinedAt: new Date(rm.joinedAtMs).toISOString(),
        availableSlots: [],
        hasSubmittedTime: false,
        privateBudgetVnd: null,
        placeVotes: votesByUid.get(rm.uid) ?? {},
      });
    }

    // Enrich frozen places with fresh published Supabase media/videos when available
    const enrichedPlaces = (() => {
      if (!publicCatalog || publicCatalog.places.length === 0) return rawActiveRoom.places;
      const bySupabaseId = new Map(
        publicCatalog.places.map((p) => [p.supabasePlaceId || p.id, p])
      );
      return rawActiveRoom.places.map((place) => {
        const lookupId = place.supabasePlaceId || place.id;
        const fresh = bySupabaseId.get(lookupId);
        if (!fresh) return place;
        return {
          ...place,
          imageUrl: fresh.imageUrl || place.imageUrl,
          galleryImages:
            fresh.galleryImages && fresh.galleryImages.length > 0
              ? fresh.galleryImages
              : place.galleryImages,
          realVideos:
            fresh.realVideos && fresh.realVideos.length > 0
              ? fresh.realVideos
              : place.realVideos,
          googleMapsUrl: fresh.googleMapsUrl || place.googleMapsUrl,
        };
      });
    })();

    return {
      ...rawActiveRoom,
      places: enrichedPlaces,
      members: mergedMembers,
    };
  }, [rawActiveRoom, realtimeMembers, realtimeVotes, publicCatalog]);

  const activeMemberId = activeRoom ? activeMemberByRoom[activeRoom.code] : undefined;
  const currentMember = useMemo<MemberRecord | null>(() => {
    if (!activeRoom) return null;
    if (activeMemberId) {
      const found = activeRoom.members.find((m) => m.id === activeMemberId);
      if (found) return found;
    }
    if (user && !activeRoom.isDemo) {
      const byUid = activeRoom.members.find((m) => m.userId === user.uid);
      if (byUid) return byUid;
    }
    return activeRoom.members[0] || null;
  }, [activeRoom, activeMemberId, user]);

  // Live Firestore subscriptions (room doc + members subcollection + votes subcollection + online presence)
  useEffect(() => {
    if (!authReady || !user || !activeNonDemoRoomCode) {
      setRealtimeMembers([]);
      setRealtimeVotes([]);
      setActiveMatchPlaceId(null);
      return;
    }

    const roomCode = activeNonDemoRoomCode;
    const roomSnapshot = roomsRef.current[roomCode];
    const displayName =
      profile?.displayName ||
      roomSnapshot?.members.find((m) => m.userId === user.uid)?.nickname ||
      user.displayName ||
      'Thành viên';
    const photoURL = profile?.photoURL || user.photoURL || '';
    const initialSwiped = Object.keys(
      roomSnapshot?.members.find((m) => m.userId === user.uid)?.placeVotes ?? {}
    ).length;

    void upsertRealtimeRoomMember({
      roomCode,
      uid: user.uid,
      displayName,
      photoURL,
      isOnline: true,
      swipedCount: initialSwiped,
    });

    if (roomSnapshot) {
      void upsertUserRoomHistory({
        uid: user.uid,
        room: roomSnapshot,
        role:
          roomSnapshot.hostId === user.uid || roomSnapshot.ownerId === user.uid
            ? 'host'
            : 'member',
        memberCount: roomSnapshot.members.length,
      });
    }

    const unsubRoom = subscribeSharedRoomFromFirestore(
      roomCode,
      (remoteRoom) => {
        if (!remoteRoom) return;
        setRooms((prev) => {
          const local = prev[remoteRoom.code];
          if (local && JSON.stringify(local) === JSON.stringify(remoteRoom)) {
            return prev;
          }
          return {
            ...prev,
            [remoteRoom.code]: remoteRoom,
          };
        });
      },
      () => {
        // Silently keep local room state if remote listener fails
      }
    );

    const unsubMembers = subscribeRealtimeRoomMembers(
      roomCode,
      (members) => setRealtimeMembers(members),
      () => {
        // Ignore subcollection read errors gracefully
      }
    );

    const unsubVotes = subscribeRealtimeRoomVotes(
      roomCode,
      (votes) => setRealtimeVotes(votes),
      () => {
        // Ignore subcollection read errors gracefully
      }
    );

    const handlePageHide = () => {
      void setRealtimeMemberOnlineStatus(roomCode, user.uid, false);
    };
    const handleVisibilityChange = () => {
      void setRealtimeMemberOnlineStatus(
        roomCode,
        user.uid,
        document.visibilityState === 'visible'
      );
    };
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      unsubRoom();
      unsubMembers();
      unsubVotes();
      void setRealtimeMemberOnlineStatus(roomCode, user.uid, false);
    };
  }, [authReady, user, activeNonDemoRoomCode, profile?.displayName, profile?.photoURL]);

  // Automatic unanimous match detection across all connected members in a realtime room
  useEffect(() => {
    if (!activeRoom || activeRoom.isDemo || !activeRoom.features.places) return;
    if (activeRoom.places.length === 0) return;

    const rtMembersForRoom = realtimeMembers.filter(
      (m) => m.roomCode.toUpperCase() === activeRoom.code.toUpperCase()
    );
    const rtVotesForRoom = realtimeVotes.filter(
      (v) => v.roomCode.toUpperCase() === activeRoom.code.toUpperCase()
    );

    let matchedPlaceId: string | null = null;

    const onlineMembers = rtMembersForRoom.filter((m) => m.isOnline);
    const targetMembers = onlineMembers.length >= 2 ? onlineMembers : rtMembersForRoom;

    if (targetMembers.length >= 2) {
      const requiredUids = targetMembers.map((m) => m.uid);
      for (const place of activeRoom.places) {
        const likerUids = new Set(
          rtVotesForRoom
            .filter((v) => v.placeId === place.id && v.vote === 'like')
            .map((v) => v.uid)
        );
        if (requiredUids.every((uid) => likerUids.has(uid))) {
          const matchKey = `${activeRoom.code}:${place.id}`;
          if (!dismissedMatchKeysRef.current.has(matchKey)) {
            matchedPlaceId = place.id;
            dismissedMatchKeysRef.current.add(matchKey);
            break;
          }
        }
      }
    } else if (activeRoom.members.length >= 2) {
      for (const place of activeRoom.places) {
        const allLiked = activeRoom.members.every((m) => m.placeVotes[place.id] === 'like');
        if (allLiked) {
          const matchKey = `${activeRoom.code}:${place.id}`;
          if (!dismissedMatchKeysRef.current.has(matchKey)) {
            matchedPlaceId = place.id;
            dismissedMatchKeysRef.current.add(matchKey);
            break;
          }
        }
      }
    }

    if (matchedPlaceId) {
      setActiveMatchPlaceId(matchedPlaceId);
      const matchedPlace = activeRoom.places.find((p) => p.id === matchedPlaceId);
      if (user && matchedPlace) {
        void upsertUserRoomHistory({
          uid: user.uid,
          room: activeRoom,
          role:
            activeRoom.hostId === user.uid || activeRoom.ownerId === user.uid ? 'host' : 'member',
          memberCount: Math.max(activeRoom.members.length, rtMembersForRoom.length),
          matchedPlaceName: matchedPlace.name,
          matchedPlaceMapsUrl: matchedPlace.googleMapsUrl,
        });
      }
    }
  }, [activeRoom, realtimeMembers, realtimeVotes, user]);

  const openAuthModal = useCallback((reason?: string, afterAuthAction?: () => void) => {
    setAuthModal({ open: true, reason, afterAuthAction });
  }, []);

  const navigateToProfile = useCallback(
    (tab?: ProfileTabId) => {
      if (authReady && !user) {
        openAuthModal('Vui lòng đăng nhập để xem Hồ sơ của tôi và lịch sử chuyến đi.', () => {
          setView({ kind: 'profile', tab: tab || 'trips' });
        });
        return;
      }
      setView({ kind: 'profile', tab: tab || 'trips' });
    },
    [authReady, user, openAuthModal]
  );

  const lookupRemoteRoom = useCallback(
    async (roomCode: string): Promise<RoomData | null> => {
      const existing = roomsRef.current[roomCode];
      if (existing) return existing;
      if (!user) return null;

      try {
        const remote = await fetchSharedRoomFromFirestore(roomCode);
        if (!remote) return null;
        const normalized = normalizeRoomData(remote);
        setRooms((prev) => ({ ...prev, [normalized.code]: normalized }));
        return normalized;
      } catch {
        return null;
      }
    },
    [user]
  );

  const updateRoom = useCallback(
    (
      roomCode: string,
      updater: (room: RoomData) => RoomData,
      syncScope: 'all' | 'planner' = 'all'
    ) => {
      const target = roomsRef.current[roomCode];
      if (!target) return;
      const updated = updater(target);
      setRooms((prev) => ({
        ...prev,
        [roomCode]: updated,
      }));
      if (user && !updated.isDemo) {
        if (syncScope === 'planner') {
          if (plannerSyncTimerRef.current !== null) {
            window.clearTimeout(plannerSyncTimerRef.current);
          }
          plannerSyncTimerRef.current = window.setTimeout(() => {
            const latest = roomsRef.current[roomCode];
            if (latest && !latest.isDemo) {
              void syncRoomWithAccount(latest, undefined, 'planner');
            }
          }, 450);
        } else {
          void syncRoomWithAccount(updated, undefined, 'all');
        }
      }
    },
    [user, syncRoomWithAccount]
  );

  const updateCurrentMember = useCallback(
    (roomCode: string, memberId: string, updater: (member: MemberRecord) => MemberRecord) => {
      updateRoom(roomCode, (room) => ({
        ...room,
        members: room.members.map((m) => (m.id === memberId ? updater(m) : m)),
      }));
    },
    [updateRoom]
  );

  // Auto-join & F5 recovery when a signed-in Google user opens a non-demo /room/:roomCode invite link
  useEffect(() => {
    if (
      !authReady ||
      !user ||
      view.kind !== 'join' ||
      !view.prefillCode ||
      view.errorReason ||
      isSampleRoomCode(view.prefillCode)
    ) {
      return;
    }

    const code = view.prefillCode.trim().toUpperCase();
    const attemptKey = `${user.uid}:${code}`;
    if (autoJoinAttemptedRef.current === attemptKey) return;
    autoJoinAttemptedRef.current = attemptKey;

    let cancelled = false;
    setIsAutoJoiningRoom(true);

    void (async () => {
      try {
        const target = await lookupRemoteRoom(code);
        if (cancelled || !target || target.status !== 'active') return;

        const displayName =
          (profile?.displayName || user.displayName || 'Thành viên').trim().slice(0, 24) ||
          'Thành viên';
        const photoURL = profile?.photoURL || user.photoURL || '';

        const existingMember = target.members.find((m) => m.userId === user.uid);
        let memberId = existingMember?.id;
        let nextRoom = target;

        if (!existingMember) {
          memberId = `member-${user.uid.slice(0, 8)}-${Date.now()}`;
          const newMember: MemberRecord = {
            id: memberId,
            nickname: displayName,
            userId: user.uid,
            photoURL,
            isOnline: true,
            isHost: false,
            joinedAt: new Date().toISOString(),
            availableSlots: [],
            hasSubmittedTime: false,
            privateBudgetVnd: null,
            placeVotes: {},
          };
          nextRoom = {
            ...target,
            members: [...target.members, newMember],
          };
          setRooms((prev) => ({ ...prev, [code]: nextRoom }));
          void syncRoomWithAccount(nextRoom, 'participant', 'all');
        }

        if (memberId) {
          setActiveMemberByRoom((prev) => ({ ...prev, [code]: memberId! }));
        }

        void upsertRealtimeRoomMember({
          roomCode: code,
          uid: user.uid,
          displayName: existingMember?.nickname || displayName,
          photoURL,
          isOnline: true,
          swipedCount: Object.keys(existingMember?.placeVotes ?? {}).length,
        });
        void upsertUserRoomHistory({
          uid: user.uid,
          room: nextRoom,
          role: existingMember?.isHost || nextRoom.hostId === user.uid ? 'host' : 'member',
          memberCount: nextRoom.members.length,
        });

        const firstStep = getEnabledSteps(nextRoom)[0];
        if (!cancelled) {
          setView({ kind: 'room', roomCode: code, step: firstStep });
        }
      } finally {
        if (!cancelled) setIsAutoJoiningRoom(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user, view, lookupRemoteRoom, profile?.displayName, profile?.photoURL, syncRoomWithAccount]);

  const handleCreateRoomSubmit = async (params: {
    title: string;
    area: string;
    activities: ActivityType[];
    priceTier: NonNullable<RoomFilters['priceTier']>;
    startDateIso: string;
    numDays: number;
    features: RoomFeatures;
    enableTripPlanner: boolean;
    hostNickname: string;
  }): Promise<RoomData> => {
    const code = await generateUniqueRoomCode(Object.keys(roomsRef.current));
    const hostMemberId = `member-${Date.now()}`;
    const hostPhoto = profile?.photoURL || user?.photoURL || '';
    const hostMember: MemberRecord = {
      id: hostMemberId,
      nickname: params.hostNickname,
      userId: user?.uid,
      photoURL: hostPhoto,
      isOnline: true,
      isHost: true,
      joinedAt: new Date().toISOString(),
      availableSlots: [],
      hasSubmittedTime: false,
      privateBudgetVnd: null,
      placeVotes: {},
    };

    const safeActivities: ActivityType[] =
      params.activities.length > 0 ? params.activities : ['Ăn uống'];

    // Ensure latest published places from Supabase are loaded before freezing placeIds
    let catalogPlaces = publicCatalogRef.current?.places ?? [];
    if (catalogPlaces.length === 0) {
      const freshCatalog = await fetchPublicCatalog();
      if (freshCatalog) {
        publicCatalogRef.current = freshCatalog;
        catalogPlaces = freshCatalog.places;
      }
    }

    const matchedPlaces = params.features.places
      ? (() => {
          const livePlaces = selectCatalogPlacesForRoom(
            catalogPlaces,
            params.area,
            safeActivities,
            12,
            params.priceTier
          );
          if (livePlaces.length >= 6) return livePlaces;
          const fallback = buildPlacesForCustomRoom(params.area, safeActivities);
          const seenNames = new Set(livePlaces.map((p) => p.name.trim().toLowerCase()));
          const merged = [...livePlaces];
          for (const item of fallback) {
            if (merged.length >= 12) break;
            if (!seenNames.has(item.name.trim().toLowerCase())) {
              seenNames.add(item.name.trim().toLowerCase());
              merged.push(item);
            }
          }
          return merged;
        })()
      : [];

    const frozenPlaceIds = matchedPlaces.map((p) => p.supabasePlaceId || p.id);

    const newRoom: RoomData = {
      code,
      roomCode: code,
      hostId: user?.uid,
      ownerId: user?.uid,
      title: params.title,
      area: params.area,
      filters: {
        area: params.area,
        categories: safeActivities,
        priceTier: params.priceTier,
      },
      placeIds: frozenPlaceIds,
      roomPhase: 'waiting',
      activity: safeActivities[0],
      activities: safeActivities,
      enableTimeStep: params.features.time,
      enableTripPlanner: params.enableTripPlanner,
      features: { ...params.features },
      days: buildRoomDays(params.startDateIso, params.numDays),
      places: matchedPlaces,
      members: [hostMember],
      isLocked: false,
      isDemo: false,
      status: 'active',
      confirmedPlan: null,
      tripPlanner: null,
      createdAt: new Date().toISOString(),
    };

    setRooms((prev) => ({ ...prev, [code]: newRoom }));
    setActiveMemberByRoom((prev) => ({ ...prev, [code]: hostMemberId }));

    if (user) {
      void syncRoomWithAccount(newRoom, 'creator', 'all');
      void upsertRealtimeRoomMember({
        roomCode: code,
        uid: user.uid,
        displayName: params.hostNickname,
        photoURL: hostPhoto,
        isOnline: true,
        swipedCount: 0,
      });
      void upsertUserRoomHistory({
        uid: user.uid,
        room: newRoom,
        role: 'host',
        memberCount: 1,
      });
    }

    return newRoom;
  };

  const handleEnterRoom = (roomCode: string) => {
    const target = roomsRef.current[roomCode];
    if (!target || target.status !== 'active') {
      setView({
        kind: 'join',
        prefillCode: roomCode,
        errorReason: 'Phòng này không hợp lệ hoặc đã hết hạn.',
      });
      return;
    }
    const firstStep = getEnabledSteps(target)[0];
    setView({ kind: 'room', roomCode: target.code, step: firstStep });
  };

  const handleStartTripPlanner = useCallback(
    (roomCode: string, initialTab: PlannerTabId = 'itinerary') => {
      const target = roomsRef.current[roomCode];
      if (!target || !target.enableTripPlanner) return;

      if (!target.tripPlanner) {
        const initialized = initializeTripPlannerFromRoom(target);
        updateRoom(
          roomCode,
          (room) => ({
            ...room,
            tripPlanner: initialized,
          }),
          'all'
        );
      }

      setView({
        kind: 'room',
        roomCode: target.code,
        step: 'planner',
        plannerTab: initialTab,
      });
    },
    [updateRoom]
  );

  const handleUpdateTripPlanner = useCallback(
    (roomCode: string, updater: (prev: TripPlannerData) => TripPlannerData) => {
      updateRoom(
        roomCode,
        (room) => {
          if (!room.tripPlanner) return room;
          const next = updater(room.tripPlanner);
          return {
            ...room,
            tripPlanner: {
              ...next,
              updatedAt: new Date().toISOString(),
            },
          };
        },
        'planner'
      );
    },
    [updateRoom]
  );

  const resolveAndActivateRoom = useCallback(
    async (roomCode: string): Promise<RoomData | null> => {
      let target: RoomData | null = roomsRef.current[roomCode] || null;
      if (!target) {
        target = await lookupRemoteRoom(roomCode);
      }
      if (!target) return null;

      const displayNameLower = (profile?.displayName || user?.displayName || '').trim().toLowerCase();
      const matchedMember =
        target.members.find((m) => user && m.userId === user.uid) ||
        (displayNameLower
          ? target.members.find((m) => m.nickname.trim().toLowerCase() === displayNameLower)
          : undefined) ||
        target.members.find((m) => m.isHost) ||
        target.members[0];

      if (matchedMember) {
        setActiveMemberByRoom((prev) => ({ ...prev, [target!.code]: matchedMember.id }));
      }
      return target;
    },
    [lookupRemoteRoom, profile?.displayName, user]
  );

  const handleOpenTripRoom = useCallback(
    async (roomCode: string) => {
      const target = await resolveAndActivateRoom(roomCode);
      if (!target) {
        setView({
          kind: 'join',
          prefillCode: roomCode,
          errorReason: `Không tìm thấy dữ liệu phòng ${roomCode}. Bạn có thể thử tìm lại mã phòng.`,
        });
        return;
      }

      const firstStep = getEnabledSteps(target)[0];
      setView({ kind: 'room', roomCode: target.code, step: firstStep });
    },
    [resolveAndActivateRoom]
  );

  const handleOpenTripPlannerFromProfile = useCallback(
    async (roomCode: string, tab: PlannerTabId) => {
      const target = await resolveAndActivateRoom(roomCode);
      if (!target) {
        setView({
          kind: 'join',
          prefillCode: roomCode,
          errorReason: `Không tìm thấy dữ liệu phòng ${roomCode}.`,
        });
        return;
      }

      if (target.enableTripPlanner) {
        if (!target.tripPlanner) {
          const initialized = initializeTripPlannerFromRoom(target);
          setRooms((prev) => ({
            ...prev,
            [target.code]: { ...target, tripPlanner: initialized },
          }));
          if (user && !target.isDemo) {
            void syncRoomWithAccount({ ...target, tripPlanner: initialized }, undefined, 'all');
          }
        }
        setView({ kind: 'room', roomCode: target.code, step: 'planner', plannerTab: tab });
      } else {
        setView({ kind: 'room', roomCode: target.code, step: 'results' });
      }
    },
    [resolveAndActivateRoom, syncRoomWithAccount, user]
  );

  const handleJoinAsNewMember = (
    roomCode: string,
    nickname: string
  ): { ok: boolean; error?: string } => {
    const target = roomsRef.current[roomCode];
    if (!target) {
      return { ok: false, error: 'Không tìm thấy phòng này.' };
    }
    if (target.status === 'expired') {
      return { ok: false, error: 'Phòng này đã hết hạn.' };
    }

    const normalized = nickname.trim().toLowerCase();
    const duplicate = target.members.some(
      (m) => m.nickname.trim().toLowerCase() === normalized
    );
    if (duplicate) {
      return {
        ok: false,
        error: `Biệt danh “${nickname.trim()}” đã có trong phòng. Hãy chọn biệt danh khác hoặc bấm chọn tên có sẵn bên dưới.`,
      };
    }

    const newMemberId = `member-${Date.now()}`;
    const photoURL = profile?.photoURL || user?.photoURL || '';
    const newMember: MemberRecord = {
      id: newMemberId,
      nickname: nickname.trim(),
      userId: user?.uid,
      photoURL,
      isOnline: true,
      isHost: false,
      joinedAt: new Date().toISOString(),
      availableSlots: [],
      hasSubmittedTime: false,
      privateBudgetVnd: null,
      placeVotes: {},
    };

    const updatedRoom: RoomData = {
      ...target,
      members: [...target.members, newMember],
    };

    setRooms((prev) => ({ ...prev, [roomCode]: updatedRoom }));
    setActiveMemberByRoom((prev) => ({ ...prev, [roomCode]: newMemberId }));

    if (user && !updatedRoom.isDemo) {
      void syncRoomWithAccount(updatedRoom, 'participant', 'all');
      void upsertRealtimeRoomMember({
        roomCode,
        uid: user.uid,
        displayName: nickname.trim(),
        photoURL,
        isOnline: true,
        swipedCount: 0,
      });
      void upsertUserRoomHistory({
        uid: user.uid,
        room: updatedRoom,
        role: 'member',
        memberCount: updatedRoom.members.length,
      });
    }

    const firstStep = getEnabledSteps(updatedRoom)[0];
    setView({ kind: 'room', roomCode, step: firstStep });
    return { ok: true };
  };

  const handleJoinAsExistingMember = (roomCode: string, memberId: string) => {
    const target = roomsRef.current[roomCode];
    if (!target || target.status !== 'active') return;

    let nextRoom = target;
    const chosen = target.members.find((m) => m.id === memberId);

    if (user && !target.isDemo && chosen) {
      const photoURL = profile?.photoURL || user.photoURL || '';
      if (!chosen.userId) {
        nextRoom = {
          ...target,
          members: target.members.map((m) =>
            m.id === memberId ? { ...m, userId: user.uid, photoURL, isOnline: true } : m
          ),
        };
        setRooms((prev) => ({ ...prev, [roomCode]: nextRoom }));
      }
      void syncRoomWithAccount(nextRoom, chosen.isHost ? 'creator' : 'participant', 'all');
      void upsertRealtimeRoomMember({
        roomCode,
        uid: user.uid,
        displayName: chosen.nickname,
        photoURL,
        isOnline: true,
        swipedCount: Object.keys(chosen.placeVotes).length,
      });
      void upsertUserRoomHistory({
        uid: user.uid,
        room: nextRoom,
        role: chosen.isHost ? 'host' : 'member',
        memberCount: nextRoom.members.length,
      });
    }

    setActiveMemberByRoom((prev) => ({ ...prev, [roomCode]: memberId }));
    const firstStep = getEnabledSteps(nextRoom)[0];
    setView({ kind: 'room', roomCode, step: firstStep });
  };

  const handleResetDemo = () => {
    const freshDemo = createDemoRoom();
    setRooms((prev) => ({ ...prev, [DEMO_ROOM_CODE]: freshDemo }));
    setActiveMemberByRoom((prev) => ({ ...prev, [DEMO_ROOM_CODE]: freshDemo.members[0].id }));
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopBar
        view={view}
        activeRoom={activeRoom}
        onNavigateHome={() => setView({ kind: 'home' })}
        onNavigateCreate={() => setView({ kind: 'create' })}
        onNavigateJoin={() => setView({ kind: 'join' })}
        onNavigateProfile={navigateToProfile}
        onOpenAuthModal={() => openAuthModal()}
        onOpenShareModal={() => setShowShareModal(true)}
      />

      <div className="flex-1">
        {view.kind === 'home' && (
          <HomeView
            onCreateRoom={() => setView({ kind: 'create' })}
            onJoinRoom={() => setView({ kind: 'join' })}
            onSwitchToSolo={() => setView({ kind: 'solo' })}
          />
        )}

        {view.kind === 'solo' && (
          <SoloView
            onSwitchToGroup={() => setView({ kind: 'home' })}
            onRequireAuth={() =>
              openAuthModal('Đăng nhập để lưu địa điểm yêu thích vào Hồ sơ cá nhân của bạn.')
            }
          />
        )}

        {view.kind === 'create' &&
          (!authReady ? (
            <main className="max-w-lg mx-auto px-4 py-20 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-orange-600" />
            </main>
          ) : !user ? (
            <GoogleAuthGate
              title="Đăng nhập với Google để tiếp tục"
              description="Đăng nhập bằng tài khoản Google để tạo phòng nhóm realtime, chia sẻ link mời bạn bè và tự động lưu lịch sử Chốt Kèo."
              badgeText="Tạo phòng nhóm"
              onSuccess={() => savePendingAuthAction(null)}
              onBackHome={() => {
                savePendingAuthAction(null);
                setView({ kind: 'home' });
              }}
              onOpenDemo={() => {
                savePendingAuthAction(null);
                setView({ kind: 'join', prefillCode: DEMO_ROOM_CODE });
              }}
            />
          ) : (
            <CreateRoomView
              onCreateRoomSubmit={handleCreateRoomSubmit}
              onEnterRoom={handleEnterRoom}
              onBackHome={() => setView({ kind: 'home' })}
            />
          ))}

        {view.kind === 'join' &&
          (isAutoJoiningRoom ||
          (view.prefillCode && !isSampleRoomCode(view.prefillCode) && !authReady) ? (
            <main className="max-w-lg mx-auto px-4 py-20 flex flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-orange-600" />
              <p className="text-sm font-medium text-slate-600">
                Đang kết nối vào phòng nhóm realtime...
              </p>
            </main>
          ) : view.prefillCode && !isSampleRoomCode(view.prefillCode) && !user ? (
            <GoogleAuthGate
              title="Đăng nhập với Google để vào phòng"
              description="Bạn vừa mở link mời tham gia phòng nhóm Chốt Kèo. Đăng nhập bằng Google để đồng bộ lượt quẹt và nhận thông báo chốt kèo realtime cùng cả nhóm."
              badgeText={`Phòng ${view.prefillCode.toUpperCase()}`}
              onSuccess={() => savePendingAuthAction(null)}
              onBackHome={() => {
                savePendingAuthAction(null);
                setView({ kind: 'home' });
              }}
              onOpenDemo={() => {
                savePendingAuthAction(null);
                setView({ kind: 'join', prefillCode: DEMO_ROOM_CODE });
              }}
            />
          ) : (
            <JoinRoomView
              rooms={rooms}
              prefillCode={view.prefillCode}
              initialError={view.errorReason}
              onLookupRemoteRoom={lookupRemoteRoom}
              onRequireAuthForRoom={(roomCode) => {
                savePendingAuthAction({ kind: 'join-invite', roomCode });
                setView({ kind: 'join', prefillCode: roomCode });
              }}
              onJoinAsNewMember={handleJoinAsNewMember}
              onJoinAsExistingMember={handleJoinAsExistingMember}
              onBackHome={() => setView({ kind: 'home' })}
            />
          ))}

        {view.kind === 'profile' && (
          <ProfileView
            key={view.tab || 'trips'}
            initialTab={view.tab}
            onOpenAuthModal={(reason) => openAuthModal(reason)}
            onOpenTripRoom={handleOpenTripRoom}
            onOpenTripPlanner={handleOpenTripPlannerFromProfile}
            onCreateRoom={() => setView({ kind: 'create' })}
            onSignedOut={() => setView({ kind: 'home' })}
          />
        )}

        {view.kind === 'room' && activeRoom && currentMember && (
          <RoomWorkspace
            room={activeRoom}
            currentMember={currentMember}
            activeStep={view.step}
            activePlannerTab={view.plannerTab || 'itinerary'}
            realtimeMembers={realtimeMembers}
            realtimeVotes={realtimeVotes}
            onStartSwiping={() => {
              if (!activeRoom.isDemo) {
                updateRoom(activeRoom.code, (room) => ({
                  ...room,
                  roomPhase: 'swiping',
                }));
                void updateRealtimeRoomPhase(activeRoom.code, 'swiping');
              }
              if (activeRoom.features.places) {
                setView({
                  kind: 'room',
                  roomCode: activeRoom.code,
                  step: 'places',
                  plannerTab: view.plannerTab,
                });
              }
            }}
            onChangeStep={(step) =>
              setView({
                kind: 'room',
                roomCode: activeRoom.code,
                step,
                plannerTab: view.plannerTab,
              })
            }
            onChangePlannerTab={(plannerTab) =>
              setView({
                kind: 'room',
                roomCode: activeRoom.code,
                step: 'planner',
                plannerTab,
              })
            }
            onToggleSlot={(slotKey) => {
              if (activeRoom.isLocked) return;
              updateCurrentMember(activeRoom.code, currentMember.id, (member) => {
                const exists = member.availableSlots.includes(slotKey);
                const nextSlots = exists
                  ? member.availableSlots.filter((k) => k !== slotKey)
                  : [...member.availableSlots, slotKey];
                return {
                  ...member,
                  availableSlots: nextSlots,
                  hasSubmittedTime: nextSlots.length > 0,
                };
              });
            }}
            onSetSlots={(slotKeys) => {
              if (activeRoom.isLocked) return;
              updateCurrentMember(activeRoom.code, currentMember.id, (member) => ({
                ...member,
                availableSlots: slotKeys,
                hasSubmittedTime: slotKeys.length > 0,
              }));
            }}
            onSaveBudget={(amountVnd) => {
              if (activeRoom.isLocked) return;
              updateCurrentMember(activeRoom.code, currentMember.id, (member) => ({
                ...member,
                privateBudgetVnd: amountVnd,
              }));
            }}
            onVotePlace={(placeId: string, vote: PlaceVoteValue) => {
              if (activeRoom.isLocked) return;
              const nextVotes = {
                ...currentMember.placeVotes,
                [placeId]: vote,
              };
              const nextSwipedCount = Object.keys(nextVotes).length;

              updateCurrentMember(activeRoom.code, currentMember.id, (member) => ({
                ...member,
                placeVotes: nextVotes,
              }));

              if (!activeRoom.isDemo && user) {
                void upsertRealtimeRoomVote({
                  roomCode: activeRoom.code,
                  placeId,
                  uid: user.uid,
                  displayName: currentMember.nickname,
                  photoURL: profile?.photoURL || user.photoURL || '',
                  vote,
                  swipedCount: nextSwipedCount,
                });

                if (
                  activeRoom.roomPhase === 'waiting' &&
                  (currentMember.isHost || activeRoom.hostId === user.uid)
                ) {
                  updateRoom(activeRoom.code, (room) => ({
                    ...room,
                    roomPhase: 'swiping',
                  }));
                  void updateRealtimeRoomPhase(activeRoom.code, 'swiping');
                }
              }
            }}
            onClearPlaceVote={(placeId: string) => {
              if (activeRoom.isLocked) return;
              const nextVotes = { ...currentMember.placeVotes };
              delete nextVotes[placeId];
              const nextSwipedCount = Object.keys(nextVotes).length;

              updateCurrentMember(activeRoom.code, currentMember.id, (member) => ({
                ...member,
                placeVotes: nextVotes,
              }));

              if (!activeRoom.isDemo && user) {
                void deleteRealtimeRoomVote({
                  roomCode: activeRoom.code,
                  placeId,
                  uid: user.uid,
                  displayName: currentMember.nickname,
                  photoURL: profile?.photoURL || user.photoURL || '',
                  swipedCount: nextSwipedCount,
                });
              }
            }}
            onToggleLock={() => {
              updateRoom(activeRoom.code, (room) => ({
                ...room,
                isLocked: !room.isLocked,
              }));
            }}
            onConfirmPlan={(plan: ConfirmedPlan) => {
              updateRoom(activeRoom.code, (room) => ({
                ...room,
                isLocked: true,
                roomPhase: 'completed',
                confirmedPlan: plan,
              }));
              if (!activeRoom.isDemo && user) {
                void updateRealtimeRoomPhase(activeRoom.code, 'completed');
                void upsertUserRoomHistory({
                  uid: user.uid,
                  room: { ...activeRoom, roomPhase: 'completed', confirmedPlan: plan },
                  role:
                    activeRoom.hostId === user.uid || activeRoom.ownerId === user.uid
                      ? 'host'
                      : 'member',
                  memberCount: Math.max(activeRoom.members.length, realtimeMembers.length),
                  matchedPlaceName:
                    plan.selectedPlaces?.[0]?.name || plan.placeName || undefined,
                  matchedPlaceMapsUrl: plan.selectedPlaces?.[0]?.googleMapsUrl || undefined,
                });
              }
            }}
            onClearConfirmedPlan={() => {
              updateRoom(activeRoom.code, (room) => ({
                ...room,
                isLocked: false,
                roomPhase: 'swiping',
                confirmedPlan: null,
              }));
              if (!activeRoom.isDemo && user) {
                void updateRealtimeRoomPhase(activeRoom.code, 'swiping');
              }
            }}
            onStartTripPlanner={() => handleStartTripPlanner(activeRoom.code, 'itinerary')}
            onUpdateTripPlanner={(updater) => handleUpdateTripPlanner(activeRoom.code, updater)}
            onSwitchMember={(memberId) => {
              setActiveMemberByRoom((prev) => ({
                ...prev,
                [activeRoom.code]: memberId,
              }));
            }}
            onResetDemo={activeRoom.isDemo ? handleResetDemo : undefined}
            onRequireAuth={() =>
              openAuthModal('Đăng nhập để lưu địa điểm yêu thích vào Hồ sơ cá nhân của bạn.')
            }
          />
        )}

        {/* Fallback if room disappeared or invalid */}
        {view.kind === 'room' && (!activeRoom || !currentMember) && (
          <main className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
            <h1 className="text-2xl font-bold text-slate-900">Phòng không còn tồn tại</h1>
            <p className="text-sm text-slate-600">
              Mã phòng có thể đã hết hạn hoặc thuộc phiên trình duyệt trước.
            </p>
            <button
              type="button"
              onClick={() => setView({ kind: 'home' })}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700"
            >
              Quay về trang chủ
            </button>
          </main>
        )}
      </div>

      <Footer
        onNavigateHome={() => setView({ kind: 'home' })}
        onNavigateCreate={() => setView({ kind: 'create' })}
        onNavigateProfile={() => navigateToProfile('trips')}
        onOpenDemo={() => setView({ kind: 'join', prefillCode: DEMO_ROOM_CODE })}
      />

      {showShareModal && activeRoom && (
        <ShareRoomModal room={activeRoom} onClose={() => setShowShareModal(false)} />
      )}

      {activeMatchPlaceId &&
        activeRoom &&
        (() => {
          const matchedPlace = activeRoom.places.find((p) => p.id === activeMatchPlaceId);
          if (!matchedPlace) return null;

          const rtPhotoByUid = new Map<string, string>();
          for (const rtMember of realtimeMembers) {
            if (rtMember.photoURL) {
              rtPhotoByUid.set(rtMember.uid, rtMember.photoURL);
            }
          }

          const likers: MatchedLiker[] = [];
          const seenKeys = new Set<string>();
          for (const vote of realtimeVotes) {
            if (vote.placeId !== matchedPlace.id || vote.vote !== 'like') continue;
            if (seenKeys.has(vote.uid)) continue;
            seenKeys.add(vote.uid);
            likers.push({
              key: vote.uid,
              name: vote.displayName,
              photoURL: vote.photoURL || rtPhotoByUid.get(vote.uid) || '',
            });
          }
          for (const member of activeRoom.members) {
            if (member.placeVotes[matchedPlace.id] !== 'like') continue;
            const k = member.userId || member.id;
            if (seenKeys.has(k)) continue;
            seenKeys.add(k);
            likers.push({
              key: k,
              name: member.nickname,
              photoURL: member.photoURL || (member.userId ? rtPhotoByUid.get(member.userId) || '' : ''),
            });
          }

          return (
            <RealtimeMatchModal
              roomCode={activeRoom.code}
              place={matchedPlace}
              likers={likers}
              onViewLeaderboard={() => {
                setActiveMatchPlaceId(null);
                setView({
                  kind: 'room',
                  roomCode: activeRoom.code,
                  step: 'results',
                });
              }}
              onDismiss={() => setActiveMatchPlaceId(null)}
            />
          );
        })()}

      {authModal.open && (
        <AuthModal
          reasonNotice={authModal.reason}
          onClose={() => setAuthModal({ open: false })}
          onSuccess={() => {
            const action = authModal.afterAuthAction;
            setAuthModal({ open: false });
            if (action) action();
          }}
        />
      )}
    </div>
  );
}
