import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, MessageSquareText } from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { Footer } from './components/Footer';
import { GoogleAuthGate } from './components/GoogleAuthGate';
import { HomeView } from './components/HomeView';
import { JoinRoomView } from './components/JoinRoomView';
import { getQuickGuideSeenKey, QuickGuideModal } from './components/QuickGuideModal';
import { MatchedLiker, RealtimeMatchModal } from './components/RealtimeMatchModal';
import { RealtimeSyncStatus } from './components/RealtimeGroupBar';
import { RoomChatPopup } from './components/RoomChatPopup';
import { RoomWorkspace } from './components/RoomWorkspace';
import { TopBar } from './components/TopBar';

// Code-split secondary views & modals (QR, Profile, Solo, CreateRoom, Feedback) to keep initial bundle lean
const BetaFeedbackModal = lazy(() =>
  import('./components/BetaFeedbackModal').then((m) => ({ default: m.BetaFeedbackModal }))
);
const CreateRoomView = lazy(() =>
  import('./components/CreateRoomView').then((m) => ({ default: m.CreateRoomView }))
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const ShareRoomModal = lazy(() =>
  import('./components/ShareRoomModal').then((m) => ({ default: m.ShareRoomModal }))
);
const SoloView = lazy(() =>
  import('./components/SoloView').then((m) => ({ default: m.SoloView }))
);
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
  updateSharedRoomPreferences,
} from './services/firestoreService';
import {
  fetchPublicCatalog,
  PublicCatalogData,
  selectCatalogPlacesForRoom,
} from './services/publicCatalogService';
import {
  deleteRealtimeRoomMessage,
  deleteRealtimeRoomVote,
  generateUniqueRoomCode,
  kickRealtimeRoomMember,
  sendRealtimeRoomMessage,
  setRealtimeMemberOnlineStatus,
  subscribeRealtimeRoomMembers,
  subscribeRealtimeRoomMessages,
  subscribeRealtimeRoomVotes,
  syncRealtimeMemberInputs,
  updateRealtimeRoomPhase,
  upsertRealtimeRoomMember,
  upsertRealtimeRoomVote,
  upsertUserRoomHistory,
} from './services/realtimeRoomService';
import {
  ActivityType,
  AppView,
  ConfirmedPlan,
  GroupPreferenceVote,
  MemberRecord,
  PlaceOption,
  PlaceVoteValue,
  PlannerTabId,
  ProfileTabId,
  RealtimeRoomMember,
  RealtimeRoomMessage,
  RealtimeRoomVote,
  RoomData,
  RoomFeatures,
  RoomFilters,
  SelectionMode,
  TimePeriod,
  TripPlannerData,
} from './types/room';
import { buildRoomDaysFromDates, getEnabledSteps } from './utils/calculations';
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
  const { user, profile, roomHistory, authReady, syncRoomWithAccount, redirectAuthError } = useAuth();
  const [rooms, setRooms] = useState<Record<string, RoomData>>(() => getInitialRooms());
  const roomsRef = useRef<Record<string, RoomData>>(rooms);
  roomsRef.current = rooms;

  const plannerSyncTimerRef = useRef<number | null>(null);
  const memberInputsSyncTimerRef = useRef<number | null>(null);
  const memberInputsInFlightRef = useRef<boolean>(false);
  const pendingInputSeqRef = useRef<number>(0);
  const pendingMemberInputsRef = useRef<{
    roomCode: string;
    uid: string;
    displayName: string;
    photoURL: string;
    swipedCount: number;
    availableSlots: string[];
    hasSubmittedTime: boolean;
    privateBudgetVnd: number | null;
    seq: number;
  } | null>(null);
  const [memberInputsSyncStatus, setMemberInputsSyncStatus] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');
  const [memberInputsSyncError, setMemberInputsSyncError] = useState<string | null>(null);
  const activeRoomRef = useRef<RoomData | null>(null);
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
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [showQuickGuide, setShowQuickGuide] = useState(false);
  const [guideClickedThisSession, setGuideClickedThisSession] = useState(false);
  const autoShownGuideScopeRef = useRef<string | null>(null);
  const [authModal, setAuthModal] = useState<AuthModalState>({ open: false });

  // Surface Google redirect sign-in failure immediately instead of leaving the user on a silent screen
  useEffect(() => {
    if (redirectAuthError && !user) {
      setAuthModal((prev) => (prev.open ? prev : { open: true }));
    }
  }, [redirectAuthError, user]);

  // Auto-open Quick Guide once for each newly signed-in account (and once for brand-new guests on Home)
  useEffect(() => {
    if (!authReady || view.kind !== 'home' || authModal.open) return;
    const scopeKey = getQuickGuideSeenKey(user?.uid);
    if (autoShownGuideScopeRef.current === scopeKey) return;

    try {
      const seen = window.localStorage.getItem(scopeKey);
      if (!seen) {
        autoShownGuideScopeRef.current = scopeKey;
        setShowQuickGuide(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, [authReady, user?.uid, view.kind, authModal.open]);

  const handleCloseQuickGuide = useCallback(() => {
    setShowQuickGuide(false);
    try {
      window.localStorage.setItem(getQuickGuideSeenKey(user?.uid), '1');
      if (user?.uid) {
        window.localStorage.setItem(getQuickGuideSeenKey(null), '1');
      }
    } catch {
      // Ignore storage error
    }
  }, [user?.uid]);

  // Always reset scroll to top when switching screens or steps so users never land scrolled down
  const currentRoomCode = view.kind === 'room' ? view.roomCode : '';
  const currentRoomStep = view.kind === 'room' ? view.step : '';
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [view.kind, currentRoomCode, currentRoomStep]);
  const [realtimeMembers, setRealtimeMembers] = useState<RealtimeRoomMember[]>([]);
  const [realtimeVotes, setRealtimeVotes] = useState<RealtimeRoomVote[]>([]);
  const [realtimeMessages, setRealtimeMessages] = useState<RealtimeRoomMessage[]>([]);
  const [realtimeChatError, setRealtimeChatError] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [lastReadChatMsByRoom, setLastReadChatMsByRoom] = useState<Record<string, number>>({});
  const [demoMessagesByRoom, setDemoMessagesByRoom] = useState<
    Record<string, RealtimeRoomMessage[]>
  >(() => ({
    [DEMO_ROOM_CODE]: [
      {
        id: 'demo-msg-1',
        roomCode: DEMO_ROOM_CODE,
        uid: 'm-minh',
        displayName: 'Minh',
        photoURL: '',
        text: 'Mọi người chọn giờ rảnh tối thứ 6 với thứ 7 trước nha!',
        createdAtMs: Date.now() - 1000 * 60 * 12,
      },
      {
        id: 'demo-msg-2',
        roomCode: DEMO_ROOM_CODE,
        uid: 'm-thao',
        displayName: 'Thảo',
        photoURL: '',
        text: 'Mình vote xong rồi á, quẹt quán thôi 🔥',
        createdAtMs: Date.now() - 1000 * 60 * 5,
      },
    ],
  }));
  const [realtimeSyncStatus, setRealtimeSyncStatus] = useState<RealtimeSyncStatus>('connecting');
  const [realtimeSyncError, setRealtimeSyncError] = useState<string | null>(null);
  const [activeMatchPlaceId, setActiveMatchPlaceId] = useState<string | null>(null);
  const [isAutoJoiningRoom, setIsAutoJoiningRoom] = useState(false);

  const profileRef = useRef(profile);
  profileRef.current = profile;
  const dismissedMatchKeysRef = useRef<Set<string>>(new Set());
  const autoJoinAttemptedRef = useRef<string | null>(null);

  // Resume pending Create Room / Invite Link action seamlessly after Google Redirect Sign-In
  useEffect(() => {
    if (!authReady || !user) return;
    const pending = consumePendingAuthAction();
    if (!pending) return;
    if (pending.kind === 'create') {
      setView((prev) => (prev.kind === 'create' ? prev : { kind: 'create' }));
    } else if (pending.kind === 'join-invite') {
      setView((prev) =>
        prev.kind === 'join' && prev.prefillCode?.toUpperCase() === pending.roomCode.toUpperCase()
          ? prev
          : { kind: 'join', prefillCode: pending.roomCode }
      );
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

  const enrolledInActiveRoomRef = useRef<string | null>(null);

  // If a signed-in non-host participant is kicked by the host while viewing the room,
  // exit gracefully with a polite notice once realtimeMembers drops their uid.
  useEffect(() => {
    if (view.kind !== 'room' || !rawActiveRoom || rawActiveRoom.isDemo || !user) {
      enrolledInActiveRoomRef.current = null;
      return;
    }
    const isRealHost =
      rawActiveRoom.ownerId === user.uid || rawActiveRoom.hostId === user.uid;
    if (isRealHost) {
      enrolledInActiveRoomRef.current = null;
      return;
    }

    const roomKey = `${rawActiveRoom.code}:${user.uid}`;
    const isPresentInRealtime = realtimeMembers.some(
      (rm) => rm.roomCode.toUpperCase() === rawActiveRoom.code.toUpperCase() && rm.uid === user.uid
    );

    if (isPresentInRealtime) {
      enrolledInActiveRoomRef.current = roomKey;
      return;
    }

    if (
      enrolledInActiveRoomRef.current === roomKey &&
      realtimeSyncStatus === 'live'
    ) {
      enrolledInActiveRoomRef.current = null;
      setView({
        kind: 'join',
        prefillCode: rawActiveRoom.code,
        errorReason: 'Bạn đã được chủ phòng mời rời khỏi phòng này.',
      });
    }
  }, [view.kind, rawActiveRoom, user, realtimeMembers, realtimeSyncStatus]);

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
    const isRealHostUid = (uid: string | undefined): boolean =>
      Boolean(uid && (uid === rawActiveRoom.hostId || uid === rawActiveRoom.ownerId));

    const mergedMembers: MemberRecord[] = rawActiveRoom.members.map((member) => {
      const uid = member.userId;
      if (!uid) {
        return {
          ...member,
          isHost: false,
        };
      }
      seenUids.add(uid);
      const rtMember = rtMemberByUid.get(uid);
      const rtVotes = votesByUid.get(uid);
      const mergedSlots =
        rtMember?.availableSlots !== undefined ? rtMember.availableSlots : member.availableSlots;
      const mergedHasTime =
        rtMember?.hasSubmittedTime !== undefined
          ? rtMember.hasSubmittedTime
          : member.hasSubmittedTime;
      const mergedBudget =
        rtMember?.privateBudgetVnd !== undefined
          ? rtMember.privateBudgetVnd
          : member.privateBudgetVnd;

      return {
        ...member,
        isHost: isRealHostUid(uid),
        nickname: rtMember?.displayName || member.nickname,
        photoURL: rtMember?.photoURL || member.photoURL,
        isOnline: rtMember ? rtMember.isOnline : member.isOnline,
        availableSlots: mergedSlots,
        hasSubmittedTime: mergedHasTime,
        privateBudgetVnd: mergedBudget,
        preferenceVote:
          rtMember && rtMember.preferenceVote !== undefined
            ? rtMember.preferenceVote
            : member.preferenceVote,
        placeVotes: rtVotes ? { ...member.placeVotes, ...rtVotes } : member.placeVotes,
      };
    });

    for (const rm of realtimeMembers) {
      if (rm.roomCode.toUpperCase() !== rawActiveRoom.code.toUpperCase()) continue;
      if (seenUids.has(rm.uid)) continue;
      seenUids.add(rm.uid);
      mergedMembers.push({
        id: rm.uid,
        userId: rm.uid,
        nickname: rm.displayName,
        photoURL: rm.photoURL,
        isOnline: rm.isOnline,
        isHost: isRealHostUid(rm.uid),
        joinedAt: new Date(rm.joinedAtMs).toISOString(),
        availableSlots: rm.availableSlots ?? [],
        hasSubmittedTime: rm.hasSubmittedTime ?? (rm.availableSlots?.length ?? 0) > 0,
        privateBudgetVnd: rm.privateBudgetVnd ?? null,
        preferenceVote: rm.preferenceVote ?? null,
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

  activeRoomRef.current = activeRoom;

  const flushPendingMemberInputs = useCallback(() => {
    if (memberInputsSyncTimerRef.current !== null) {
      window.clearTimeout(memberInputsSyncTimerRef.current);
      memberInputsSyncTimerRef.current = null;
    }
    if (memberInputsInFlightRef.current) return;
    const pending = pendingMemberInputsRef.current;
    if (!pending) return;

    const sentSeq = pending.seq;
    memberInputsInFlightRef.current = true;
    setMemberInputsSyncStatus('saving');
    setMemberInputsSyncError(null);

    void syncRealtimeMemberInputs({
      roomCode: pending.roomCode,
      uid: pending.uid,
      displayName: pending.displayName,
      photoURL: pending.photoURL,
      swipedCount: pending.swipedCount,
      availableSlots: pending.availableSlots,
      hasSubmittedTime: pending.hasSubmittedTime,
      privateBudgetVnd: pending.privateBudgetVnd,
    })
      .then(() => {
        if (pendingMemberInputsRef.current?.seq === sentSeq) {
          pendingMemberInputsRef.current = null;
          setMemberInputsSyncStatus('saved');
          setMemberInputsSyncError(null);
        }
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err ?? '');
        const lower = msg.toLowerCase();
        let friendlyError =
          'Chưa đồng bộ được lựa chọn lên Firebase. Bấm "Thử lưu lại" để đồng bộ ngay.';
        if (lower.includes('resource-exhausted') || lower.includes('quota')) {
          friendlyError =
            'Hệ thống đang quá tải nhẹ do có nhiều nhóm truy cập cùng lúc. Vui lòng đợi vài giây rồi bấm "Thử lưu lại".';
        } else if (lower.includes('permission') || msg.includes('PERMISSION_DENIED')) {
          friendlyError =
            'Firebase từ chối quyền lưu lịch (PERMISSION_DENIED). Kiểm tra xem phòng có đang bị khóa/đã chốt hoặc cần publish lại file firestore.rules mới nhất.';
        } else if (
          lower.includes('offline') ||
          lower.includes('unavailable') ||
          lower.includes('network')
        ) {
          friendlyError =
            'Mất kết nối mạng khi lưu lịch lên Firebase. Kiểm tra mạng rồi bấm "Thử lưu lại".';
        }
        setMemberInputsSyncStatus('error');
        setMemberInputsSyncError(friendlyError);
      })
      .finally(() => {
        memberInputsInFlightRef.current = false;
        const latestPending = pendingMemberInputsRef.current;
        if (latestPending && latestPending.seq > sentSeq) {
          flushPendingMemberInputs();
        }
      });
  }, []);

  const activeMemberId = activeRoom ? activeMemberByRoom[activeRoom.code] : undefined;
  const currentMember = useMemo<MemberRecord | null>(() => {
    if (!activeRoom) return null;
    if (!activeRoom.isDemo) {
      // Strict uid binding (P0-02): real rooms never allow switching to or falling back to another member/host
      if (!user) return null;
      const byUid = activeRoom.members.find((m) => m.userId === user.uid);
      if (byUid) {
        return {
          ...byUid,
          isHost: user.uid === activeRoom.ownerId || user.uid === activeRoom.hostId,
        };
      }
      return {
        id: user.uid,
        userId: user.uid,
        nickname: (profile?.displayName || user.displayName || 'Thành viên').trim().slice(0, 24),
        photoURL: profile?.photoURL || user.photoURL || '',
        isOnline: true,
        isHost: user.uid === activeRoom.ownerId || user.uid === activeRoom.hostId,
        joinedAt: new Date().toISOString(),
        availableSlots: [],
        hasSubmittedTime: false,
        privateBudgetVnd: null,
        placeVotes: {},
      };
    }
    if (activeMemberId) {
      const found = activeRoom.members.find((m) => m.id === activeMemberId);
      if (found) return found;
    }
    return activeRoom.members[0] || null;
  }, [activeRoom, activeMemberId, user, profile?.displayName, profile?.photoURL]);

  // Reset chat popup & member input sync state when leaving or changing rooms
  useEffect(() => {
    setChatOpen(false);
    setRealtimeMessages([]);
    setRealtimeChatError(null);
    setMemberInputsSyncStatus('idle');
    setMemberInputsSyncError(null);
  }, [currentRoomCode]);

  const activeChatMessages: RealtimeRoomMessage[] = useMemo(() => {
    if (!activeRoom) return [];
    if (activeRoom.isDemo) {
      return demoMessagesByRoom[activeRoom.code] ?? [];
    }
    return realtimeMessages;
  }, [activeRoom, demoMessagesByRoom, realtimeMessages]);

  // Mark messages as read whenever chat popup is open
  useEffect(() => {
    if (!chatOpen || !activeRoom) return;
    const latestMs =
      activeChatMessages.length > 0
        ? Math.max(...activeChatMessages.map((m) => m.createdAtMs), Date.now())
        : Date.now();
    setLastReadChatMsByRoom((prev) => ({
      ...prev,
      [activeRoom.code]: Math.max(prev[activeRoom.code] ?? 0, latestMs),
    }));
  }, [chatOpen, activeRoom, activeChatMessages]);

  const unreadChatCount = useMemo(() => {
    if (!activeRoom || !currentMember || chatOpen) return 0;
    const myKey = currentMember.userId || currentMember.id;
    const lastRead = lastReadChatMsByRoom[activeRoom.code] ?? 0;
    return activeChatMessages.filter((m) => m.uid !== myKey && m.createdAtMs > lastRead).length;
  }, [activeRoom, currentMember, chatOpen, lastReadChatMsByRoom, activeChatMessages]);

  // Live Firestore subscriptions (room doc + members subcollection + votes subcollection + online presence)
  useEffect(() => {
    if (!authReady || !user || !activeNonDemoRoomCode) {
      setRealtimeMembers([]);
      setRealtimeVotes([]);
      setRealtimeSyncStatus('connecting');
      setRealtimeSyncError(null);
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
    const existingSnapMember = roomSnapshot?.members.find((m) => m.userId === user.uid);
    const initialSwiped = Object.keys(existingSnapMember?.placeVotes ?? {}).length;
    const isRealHost = Boolean(
      roomSnapshot && (roomSnapshot.hostId === user.uid || roomSnapshot.ownerId === user.uid)
    );
    const isRoomOpen = Boolean(
      roomSnapshot &&
        roomSnapshot.status === 'active' &&
        !roomSnapshot.isLocked &&
        roomSnapshot.roomPhase !== 'completed'
    );

    setRealtimeSyncStatus('connecting');
    setRealtimeSyncError(null);

    // Only enroll/update presence when room is open, user is host, or user is already enrolled.
    // Late viewers opening a locked/completed room stay cleanly read-only without hitting PERMISSION_DENIED.
    if (isRoomOpen || isRealHost || Boolean(existingSnapMember)) {
      void upsertRealtimeRoomMember({
        roomCode,
        uid: user.uid,
        displayName,
        photoURL,
        isOnline: true,
        swipedCount: initialSwiped,
      }).catch((err) => {
        console.warn('Could not update realtime member presence:', err);
      });
    }

    if (roomSnapshot) {
      void upsertUserRoomHistory({
        uid: user.uid,
        room: roomSnapshot,
        role: isRealHost ? 'host' : 'member',
        memberCount: roomSnapshot.members.length,
      }).catch(() => {
        // Non-critical history sync
      });
    }

    const handleSyncError = (err: Error) => {
      const msg = err?.message || '';
      const lower = msg.toLowerCase();
      setRealtimeSyncStatus('error');
      if (lower.includes('resource-exhausted') || lower.includes('quota')) {
        setRealtimeSyncError(
          'Hệ thống đang quá tải nhẹ do quá nhiều nhóm truy cập cùng lúc. Vui lòng đợi vài giây rồi tải lại trang.'
        );
      } else if (lower.includes('permission') || msg.includes('PERMISSION_DENIED')) {
        setRealtimeSyncError(
          'Không có quyền đọc dữ liệu phòng từ Firebase (PERMISSION_DENIED). Hãy kiểm tra firestore.rules đã được deploy chưa.'
        );
      } else {
        setRealtimeSyncError(
          'Mất kết nối đồng bộ Realtime với Firebase Firestore. Kiểm tra mạng và thử tải lại trang.'
        );
      }
    };

    const unsubRoom = subscribeSharedRoomFromFirestore(
      roomCode,
      (remoteRoom) => {
        setRealtimeSyncStatus('live');
        setRealtimeSyncError(null);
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
      handleSyncError
    );

    const unsubMembers = subscribeRealtimeRoomMembers(
      roomCode,
      (members) => {
        setRealtimeSyncStatus('live');
        setRealtimeSyncError(null);
        const pending = pendingMemberInputsRef.current;
        if (pending && pending.roomCode.toUpperCase() === roomCode.toUpperCase()) {
          const hasSelf = members.some((m) => m.uid === pending.uid);
          const merged = hasSelf
            ? members.map((m) =>
                m.uid === pending.uid
                  ? {
                      ...m,
                      availableSlots: pending.availableSlots,
                      hasSubmittedTime: pending.hasSubmittedTime,
                      privateBudgetVnd: pending.privateBudgetVnd,
                    }
                  : m
              )
            : [
                ...members,
                {
                  uid: pending.uid,
                  roomCode,
                  displayName: pending.displayName,
                  photoURL: pending.photoURL,
                  isOnline: true,
                  swipedCount: pending.swipedCount,
                  availableSlots: pending.availableSlots,
                  hasSubmittedTime: pending.hasSubmittedTime,
                  privateBudgetVnd: pending.privateBudgetVnd,
                  joinedAtMs: Date.now(),
                  updatedAtMs: Date.now(),
                },
              ];
          setRealtimeMembers(merged);
        } else {
          setRealtimeMembers(members);
        }
      },
      handleSyncError
    );

    const unsubVotes = subscribeRealtimeRoomVotes(
      roomCode,
      (votes) => setRealtimeVotes(votes),
      (err) => {
        console.warn('Realtime votes listener warning:', err);
      }
    );

    const unsubMessages = subscribeRealtimeRoomMessages(
      roomCode,
      (messages) => {
        setRealtimeChatError(null);
        setRealtimeMessages(messages);
      },
      (err) => {
        const msg = err?.message || '';
        const lower = msg.toLowerCase();
        if (lower.includes('resource-exhausted') || lower.includes('quota')) {
          setRealtimeChatError(
            'Hệ thống chat đang bận do nhiều người truy cập cùng lúc. Vui lòng đợi vài giây.'
          );
        } else if (lower.includes('permission') || msg.includes('PERMISSION_DENIED')) {
          setRealtimeChatError(
            'Chưa bật quyền chat trên Firebase (cần publish file firestore.rules mới).'
          );
        } else {
          setRealtimeChatError('Không thể tải tin nhắn realtime lúc này.');
        }
      }
    );

    let offlineTimer: number | null = null;
    let markedOffline = false;

    const handlePageHide = () => {
      if (offlineTimer !== null) {
        window.clearTimeout(offlineTimer);
        offlineTimer = null;
      }
      flushPendingMemberInputs();
      if (!markedOffline) {
        markedOffline = true;
        void setRealtimeMemberOnlineStatus(roomCode, user.uid, false);
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') {
        flushPendingMemberInputs();
        // Debounce offline write (6s) so quick tab switches never spam Firestore writes
        if (offlineTimer !== null) window.clearTimeout(offlineTimer);
        offlineTimer = window.setTimeout(() => {
          offlineTimer = null;
          if (document.visibilityState !== 'visible' && !markedOffline) {
            markedOffline = true;
            void setRealtimeMemberOnlineStatus(roomCode, user.uid, false);
          }
        }, 6000);
      } else {
        if (offlineTimer !== null) {
          window.clearTimeout(offlineTimer);
          offlineTimer = null;
        }
        if (markedOffline) {
          markedOffline = false;
          void setRealtimeMemberOnlineStatus(roomCode, user.uid, true);
        }
      }
    };
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (offlineTimer !== null) {
        window.clearTimeout(offlineTimer);
        offlineTimer = null;
      }
      flushPendingMemberInputs();
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      unsubRoom();
      unsubMembers();
      unsubVotes();
      unsubMessages();
      if (!markedOffline) {
        void setRealtimeMemberOnlineStatus(roomCode, user.uid, false);
      }
    };
  }, [authReady, user, activeNonDemoRoomCode, profile?.displayName, profile?.photoURL, flushPendingMemberInputs]);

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
    (
      roomCode: string,
      memberId: string,
      updater: (member: MemberRecord) => MemberRecord,
      options?: { syncMemberInputs?: boolean; immediate?: boolean }
    ) => {
      const target = roomsRef.current[roomCode];
      if (!target) return;

      if (target.isDemo) {
        updateRoom(roomCode, (room) => ({
          ...room,
          members: room.members.map((m) => (m.id === memberId ? updater(m) : m)),
        }));
        return;
      }

      if (!user) return;
      const mergedActive =
        activeRoomRef.current &&
        activeRoomRef.current.code.toUpperCase() === roomCode.toUpperCase()
          ? activeRoomRef.current
          : null;
      const existingInMerged = mergedActive?.members.find((m) => m.userId === user.uid);
      const existingInRoom = target.members.find((m) => m.userId === user.uid);
      const baseMember: MemberRecord = existingInMerged ?? existingInRoom ?? {
        id: user.uid,
        userId: user.uid,
        nickname: (profile?.displayName || user.displayName || 'Thành viên').trim().slice(0, 24),
        photoURL: profile?.photoURL || user.photoURL || '',
        isOnline: true,
        isHost: user.uid === target.ownerId || user.uid === target.hostId,
        joinedAt: new Date().toISOString(),
        availableSlots: [],
        hasSubmittedTime: false,
        privateBudgetVnd: null,
        placeVotes: {},
      };

      const nextMember = updater(baseMember);
      const nextMembers = existingInRoom
        ? target.members.map((m) => (m.userId === user.uid ? nextMember : m))
        : [...target.members, nextMember];

      setRooms((prev) => {
        const cur = prev[roomCode];
        if (!cur) return prev;
        return {
          ...prev,
          [roomCode]: {
            ...cur,
            members: nextMembers,
          },
        };
      });

      if (options?.syncMemberInputs) {
        const photoURL = nextMember.photoURL || profile?.photoURL || user.photoURL || '';
        const swipedCount = Object.keys(nextMember.placeVotes).length;
        const nextSeq = ++pendingInputSeqRef.current;

        pendingMemberInputsRef.current = {
          roomCode,
          uid: user.uid,
          displayName: nextMember.nickname,
          photoURL,
          swipedCount,
          availableSlots: nextMember.availableSlots,
          hasSubmittedTime: nextMember.hasSubmittedTime,
          privateBudgetVnd: nextMember.privateBudgetVnd,
          seq: nextSeq,
        };

        // Optimistically update realtimeMembers synchronously so Heatmap & Budget UI respond in 0ms
        setMemberInputsSyncStatus('saving');
        setMemberInputsSyncError(null);
        setRealtimeMembers((prev) => {
          const exists = prev.some(
            (rm) => rm.roomCode.toUpperCase() === roomCode.toUpperCase() && rm.uid === user.uid
          );
          if (exists) {
            return prev.map((rm) =>
              rm.roomCode.toUpperCase() === roomCode.toUpperCase() && rm.uid === user.uid
                ? {
                    ...rm,
                    availableSlots: nextMember.availableSlots,
                    hasSubmittedTime: nextMember.hasSubmittedTime,
                    privateBudgetVnd: nextMember.privateBudgetVnd,
                    updatedAtMs: Date.now(),
                  }
                : rm
            );
          }
          return [
            ...prev,
            {
              uid: user.uid,
              roomCode,
              displayName: nextMember.nickname,
              photoURL,
              isOnline: true,
              swipedCount,
              availableSlots: nextMember.availableSlots,
              hasSubmittedTime: nextMember.hasSubmittedTime,
              privateBudgetVnd: nextMember.privateBudgetVnd,
              joinedAtMs: Date.now(),
              updatedAtMs: Date.now(),
            },
          ];
        });

        if (options.immediate) {
          flushPendingMemberInputs();
        } else {
          if (memberInputsSyncTimerRef.current !== null) {
            window.clearTimeout(memberInputsSyncTimerRef.current);
          }
          memberInputsSyncTimerRef.current = window.setTimeout(() => {
            flushPendingMemberInputs();
          }, 300);
        }
      }
    },
    [updateRoom, user, profile?.displayName, profile?.photoURL, flushPendingMemberInputs]
  );

  // Auto-join & F5 recovery when a signed-in user opens a non-demo /room/:roomCode invite link.
  // Depends only on stable primitive values (never on profile or view object identity) so profile
  // hydration after sign-in never cancels the in-flight join and stalls the loading spinner.
  const joinPrefillCode = view.kind === 'join' ? view.prefillCode : undefined;
  const joinErrorReason = view.kind === 'join' ? view.errorReason : undefined;

  useEffect(() => {
    if (
      !authReady ||
      !user ||
      view.kind !== 'join' ||
      !joinPrefillCode ||
      joinErrorReason ||
      isSampleRoomCode(joinPrefillCode)
    ) {
      return;
    }

    const code = joinPrefillCode.trim().toUpperCase();
    const attemptKey = `${user.uid}:${code}`;
    if (autoJoinAttemptedRef.current === attemptKey) return;
    autoJoinAttemptedRef.current = attemptKey;

    let cancelled = false;
    let completed = false;
    setIsAutoJoiningRoom(true);

    void (async () => {
      try {
        const target = await lookupRemoteRoom(code);
        if (cancelled) return;

        if (!target) {
          setView({
            kind: 'join',
            prefillCode: code,
            errorReason: `Không tìm thấy phòng “${code}” trên Firebase. Kiểm tra lại mã phòng hoặc nhờ chủ phòng gửi lại link.`,
          });
          completed = true;
          return;
        }

        if (target.status !== 'active') {
          setView({
            kind: 'join',
            prefillCode: code,
            errorReason: `Phòng “${target.title}” (${code}) đã hết hạn.`,
          });
          completed = true;
          return;
        }

        const latestProfile = profileRef.current;
        const displayName =
          (latestProfile?.displayName || user.displayName || 'Thành viên').trim().slice(0, 24) ||
          'Thành viên';
        const photoURL = latestProfile?.photoURL || user.photoURL || '';

        const existingMember = target.members.find((m) => m.userId === user.uid);
        const isRealHost = target.ownerId === user.uid || target.hostId === user.uid;
        const isLockedOrCompleted =
          target.isLocked || target.roomPhase === 'completed' || Boolean(target.confirmedPlan);
        const memberId = existingMember?.id || user.uid;
        let nextRoom = target;

        if (!existingMember && !isLockedOrCompleted) {
          const newMember: MemberRecord = {
            id: user.uid,
            nickname: displayName,
            userId: user.uid,
            photoURL,
            isOnline: true,
            isHost: isRealHost,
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
          void syncRoomWithAccount(nextRoom, isRealHost ? 'creator' : 'participant', 'all');
        }

        setActiveMemberByRoom((prev) => ({ ...prev, [code]: memberId }));

        // Await member enrollment in /rooms/{code}/members/{uid} before entering the room
        // so immediate votes satisfy firestore.rules `isRoomMember(roomCode)`.
        // If room is already locked/completed and user is not enrolled/host, open read-only Results directly.
        if (!isLockedOrCompleted || isRealHost || Boolean(existingMember)) {
          try {
            await upsertRealtimeRoomMember({
              roomCode: code,
              uid: user.uid,
              displayName: existingMember?.nickname || displayName,
              photoURL,
              isOnline: true,
              swipedCount: Object.keys(existingMember?.placeVotes ?? {}).length,
            });
          } catch (enrollErr) {
            console.warn('Could not enroll realtime room member before enter:', enrollErr);
          }
        }

        void upsertUserRoomHistory({
          uid: user.uid,
          room: nextRoom,
          role: isRealHost ? 'host' : 'member',
          memberCount: nextRoom.members.length,
        }).catch(() => {
          // Non-critical history sync
        });

        const targetStep = isLockedOrCompleted ? 'results' : getEnabledSteps(nextRoom)[0];
        completed = true;
        if (!cancelled) {
          setView({ kind: 'room', roomCode: code, step: targetStep });
        }
      } finally {
        if (!cancelled) {
          setIsAutoJoiningRoom(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      if (!completed && autoJoinAttemptedRef.current === attemptKey) {
        autoJoinAttemptedRef.current = null;
      }
      setIsAutoJoiningRoom(false);
    };
  }, [authReady, user, view.kind, joinPrefillCode, joinErrorReason, lookupRemoteRoom, syncRoomWithAccount]);

  const handleCreateRoomSubmit = async (params: {
    title: string;
    area: string;
    activities: ActivityType[];
    selectionMode?: SelectionMode;
    tags?: string[];
    priceTier: NonNullable<RoomFilters['priceTier']>;
    maxPriceVnd?: number | null;
    selectedDates: string[];
    useTimeSlots: boolean;
    timeSlots: TimePeriod[];
    features: RoomFeatures;
    enableTripPlanner: boolean;
    hostNickname: string;
  }): Promise<RoomData> => {
    const code = await generateUniqueRoomCode(Object.keys(roomsRef.current));
    const hostMemberId = user?.uid || `member-${Date.now()}`;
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

    // Use Edge/localStorage-cached catalog so concurrent room creations never stampede Supabase
    const freshCatalog = await fetchPublicCatalog(false);
    let catalogPlaces = freshCatalog?.places ?? publicCatalogRef.current?.places ?? [];
    if (freshCatalog) {
      publicCatalogRef.current = freshCatalog;
      setPublicCatalog(freshCatalog);
    }

    const selectionMode: SelectionMode =
      params.selectionMode === 'group_vote' ? 'group_vote' : 'preset';

    const matchedPlaces = params.features.places
      ? (() => {
          if (selectionMode === 'group_vote') {
            return catalogPlaces.slice(0, 60);
          }
          const livePlaces = selectCatalogPlacesForRoom(
            catalogPlaces,
            params.area,
            safeActivities,
            60,
            params.priceTier,
            params.tags ?? [],
            params.maxPriceVnd ?? null,
            params.title
          );
          // Use all matching real Admin places when available (up to 60);
          // only fall back to local sample places if Supabase has 0 matching places.
          if (livePlaces.length > 0) return livePlaces;
          return buildPlacesForCustomRoom(params.area, safeActivities);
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
        tags: params.tags && params.tags.length > 0 ? params.tags : undefined,
        priceTier: params.priceTier,
        maxPriceVnd: params.maxPriceVnd ?? null,
      },
      placeIds: frozenPlaceIds,
      roomPhase: 'waiting',
      activity: safeActivities[0],
      activities: safeActivities,
      selectionMode,
      preferenceVotingStatus: selectionMode === 'group_vote' ? 'open' : 'locked',
      enableTimeStep: params.features.time,
      enableTripPlanner: params.enableTripPlanner,
      features: { ...params.features },
      days: buildRoomDaysFromDates(params.selectedDates),
      useTimeSlots: params.useTimeSlots,
      timeSlots: params.useTimeSlots ? params.timeSlots : undefined,
      places: matchedPlaces,
      members: [hostMember],
      isLocked: false,
      isDemo: false,
      status: 'active',
      confirmedPlan: null,
      tripPlanner: null,
      createdAt: new Date().toISOString(),
    };

    if (!user) {
      throw new Error('Vui lòng đăng nhập trước khi tạo phòng nhóm realtime.');
    }

    // Must persist room to Firebase Firestore BEFORE showing a shareable invite link
    await syncRoomWithAccount(newRoom, 'creator', 'all', { throwOnError: true });

    try {
      await upsertRealtimeRoomMember({
        roomCode: code,
        uid: user.uid,
        displayName: params.hostNickname,
        photoURL: hostPhoto,
        isOnline: true,
        swipedCount: 0,
        availableSlots: [],
        hasSubmittedTime: false,
        privateBudgetVnd: null,
      });
    } catch (memberErr) {
      console.warn('Could not enroll creator in realtime members subcollection:', memberErr);
    }

    setRooms((prev) => ({ ...prev, [code]: newRoom }));
    setActiveMemberByRoom((prev) => ({ ...prev, [code]: hostMemberId }));

    void upsertUserRoomHistory({
      uid: user.uid,
      room: newRoom,
      role: 'host',
      memberCount: 1,
    }).catch(() => {
      // Non-critical history sync
    });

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

      const matchedMember = target.isDemo
        ? target.members.find((m) => m.isHost) || target.members[0]
        : user
          ? target.members.find((m) => m.userId === user.uid)
          : undefined;

      if (matchedMember) {
        setActiveMemberByRoom((prev) => ({ ...prev, [target!.code]: matchedMember.id }));
      } else if (!target.isDemo && user) {
        setActiveMemberByRoom((prev) => ({ ...prev, [target!.code]: user.uid }));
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

    if (!target.isDemo && !user) {
      return { ok: false, error: 'Vui lòng đăng nhập bằng Google trước khi tham gia phòng.' };
    }

    const cleanNickname = nickname.trim();
    const normalized = cleanNickname.toLowerCase();
    const ownExisting =
      !target.isDemo && user ? target.members.find((m) => m.userId === user.uid) : undefined;

    const duplicate = target.members.some(
      (m) =>
        m.nickname.trim().toLowerCase() === normalized &&
        (!ownExisting || m.id !== ownExisting.id)
    );
    if (duplicate) {
      return {
        ok: false,
        error: target.isDemo
          ? `Biệt danh “${cleanNickname}” đã có trong phòng. Hãy chọn biệt danh khác hoặc bấm chọn tên có sẵn bên dưới.`
          : `Biệt danh “${cleanNickname}” đã được thành viên khác sử dụng. Hãy chọn biệt danh khác.`,
      };
    }

    const photoURL = profile?.photoURL || user?.photoURL || '';
    const isRealHost = Boolean(
      !target.isDemo && user && (target.ownerId === user.uid || target.hostId === user.uid)
    );
    const memberId = !target.isDemo && user ? user.uid : `member-${Date.now()}`;

    const nextMember: MemberRecord = ownExisting
      ? {
          ...ownExisting,
          nickname: cleanNickname,
          photoURL: photoURL || ownExisting.photoURL,
          isOnline: true,
          isHost: isRealHost,
        }
      : {
          id: memberId,
          nickname: cleanNickname,
          userId: user?.uid,
          photoURL,
          isOnline: true,
          isHost: isRealHost,
          joinedAt: new Date().toISOString(),
          availableSlots: [],
          hasSubmittedTime: false,
          privateBudgetVnd: null,
          placeVotes: {},
        };

    const updatedRoom: RoomData = {
      ...target,
      members: ownExisting
        ? target.members.map((m) => (m.id === ownExisting.id ? nextMember : m))
        : [...target.members, nextMember],
    };

    setRooms((prev) => ({ ...prev, [roomCode]: updatedRoom }));
    setActiveMemberByRoom((prev) => ({ ...prev, [roomCode]: nextMember.id }));

    if (user && !updatedRoom.isDemo) {
      void syncRoomWithAccount(updatedRoom, isRealHost ? 'creator' : 'participant', 'all');
      void upsertRealtimeRoomMember({
        roomCode,
        uid: user.uid,
        displayName: cleanNickname,
        photoURL,
        isOnline: true,
        swipedCount: Object.keys(nextMember.placeVotes).length,
        availableSlots: nextMember.availableSlots,
        hasSubmittedTime: nextMember.hasSubmittedTime,
        privateBudgetVnd: nextMember.privateBudgetVnd,
      });
      void upsertUserRoomHistory({
        uid: user.uid,
        room: updatedRoom,
        role: isRealHost ? 'host' : 'member',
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

    const chosen = target.members.find((m) => m.id === memberId);
    if (!chosen) return;

    // P0-02: Never allow selecting another user's identity in a real room
    if (!target.isDemo) {
      if (!user || chosen.userId !== user.uid) return;
      const isRealHost = target.ownerId === user.uid || target.hostId === user.uid;
      const photoURL = profile?.photoURL || user.photoURL || chosen.photoURL || '';
      void syncRoomWithAccount(target, isRealHost ? 'creator' : 'participant', 'all');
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
        room: target,
        role: isRealHost ? 'host' : 'member',
        memberCount: target.members.length,
      });
    }

    setActiveMemberByRoom((prev) => ({ ...prev, [roomCode]: chosen.id }));
    const firstStep = getEnabledSteps(target)[0];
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
        onOpenGuide={() => {
          setGuideClickedThisSession(true);
          setShowQuickGuide(true);
        }}
        highlightGuide={!guideClickedThisSession}
        onOpenChat={
          view.kind === 'room' && activeRoom && currentMember
            ? () => setChatOpen((prev) => !prev)
            : undefined
        }
        unreadChatCount={unreadChatCount}
      />

      <div className="flex-1">
        {view.kind === 'home' && (
          <HomeView
            onCreateRoom={() => setView({ kind: 'create' })}
            onJoinRoom={() => setView({ kind: 'join' })}
            onQuickJoinCode={(code) => setView({ kind: 'join', prefillCode: code })}
            onOpenRoom={(code) => handleEnterRoom(code)}
            recentRooms={roomHistory.slice(0, 3)}
            onSwitchToSolo={() => setView({ kind: 'solo' })}
          />
        )}

        {view.kind === 'solo' && (
          <Suspense
            fallback={
              <main className="max-w-lg mx-auto px-4 py-20 flex items-center justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-orange-600" />
              </main>
            }
          >
            <SoloView
              onSwitchToGroup={() => setView({ kind: 'home' })}
              onRequireAuth={() =>
                openAuthModal('Đăng nhập để lưu địa điểm yêu thích vào Hồ sơ cá nhân của bạn.')
              }
            />
          </Suspense>
        )}

        {view.kind === 'create' &&
          (!authReady ? (
            <main className="max-w-lg mx-auto px-4 py-20 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-orange-600" />
            </main>
          ) : !user ? (
            <GoogleAuthGate
              title="Đăng nhập để tiếp tục"
              description="Đăng nhập bằng Email & Mật khẩu hoặc Google để tạo phòng nhóm realtime, chia sẻ link mời bạn bè và tự động lưu lịch sử Chốt Kèo."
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
            <Suspense
              fallback={
                <main className="max-w-lg mx-auto px-4 py-20 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-orange-600" />
                </main>
              }
            >
              <CreateRoomView
                onCreateRoomSubmit={handleCreateRoomSubmit}
                onEnterRoom={handleEnterRoom}
                onBackHome={() => setView({ kind: 'home' })}
              />
            </Suspense>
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
              title="Đăng nhập để vào phòng"
              description="Bạn vừa mở link mời tham gia phòng nhóm Chốt Kèo. Đăng nhập bằng Email & Mật khẩu hoặc Google để đồng bộ lượt quẹt và nhận thông báo chốt kèo realtime cùng cả nhóm."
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
          <Suspense
            fallback={
              <main className="max-w-lg mx-auto px-4 py-20 flex items-center justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-orange-600" />
              </main>
            }
          >
            <ProfileView
              key={view.tab || 'trips'}
              initialTab={view.tab}
              onOpenAuthModal={(reason) => openAuthModal(reason)}
              onOpenTripRoom={handleOpenTripRoom}
              onOpenTripPlanner={handleOpenTripPlannerFromProfile}
              onCreateRoom={() => setView({ kind: 'create' })}
              onSignedOut={() => setView({ kind: 'home' })}
            />
          </Suspense>
        )}

        {view.kind === 'room' && activeRoom && currentMember && (
          <RoomWorkspace
            room={activeRoom}
            currentMember={currentMember}
            activeStep={view.step}
            activePlannerTab={view.plannerTab || 'itinerary'}
            realtimeMembers={realtimeMembers}
            realtimeVotes={realtimeVotes}
            realtimeSyncStatus={realtimeSyncStatus}
            realtimeSyncError={realtimeSyncError}
            memberInputsSyncStatus={memberInputsSyncStatus}
            memberInputsSyncError={memberInputsSyncError}
            onRetryMemberInputsSync={flushPendingMemberInputs}
            onStartSwiping={() => {
              if (!activeRoom.isDemo) {
                const isRealHost = Boolean(
                  user && (activeRoom.ownerId === user.uid || activeRoom.hostId === user.uid)
                );
                if (!isRealHost) return;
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
            onKickMember={async (targetMemberKey: string) => {
              if (activeRoom.isDemo) return;
              const isRealHost = Boolean(
                user && (activeRoom.ownerId === user.uid || activeRoom.hostId === user.uid)
              );
              if (!isRealHost || !targetMemberKey || targetMemberKey === user?.uid) return;

              await kickRealtimeRoomMember({
                roomCode: activeRoom.code,
                targetUid: targetMemberKey,
              });

              setRealtimeMembers((prev) =>
                prev.filter(
                  (rm) =>
                    !(
                      rm.roomCode.toUpperCase() === activeRoom.code.toUpperCase() &&
                      rm.uid === targetMemberKey
                    )
                )
              );
              setRealtimeVotes((prev) =>
                prev.filter(
                  (rv) =>
                    !(
                      rv.roomCode.toUpperCase() === activeRoom.code.toUpperCase() &&
                      rv.uid === targetMemberKey
                    )
                )
              );

              updateRoom(activeRoom.code, (room) => ({
                ...room,
                members: room.members.filter(
                  (m) => m.userId !== targetMemberKey && m.id !== targetMemberKey
                ),
              }));
            }}
            onChangeStep={(step) => {
              flushPendingMemberInputs();
              setView({
                kind: 'room',
                roomCode: activeRoom.code,
                step,
                plannerTab: view.plannerTab,
              });
            }}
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
              updateCurrentMember(
                activeRoom.code,
                currentMember.id,
                (member) => {
                  const exists = member.availableSlots.includes(slotKey);
                  const nextSlots = exists
                    ? member.availableSlots.filter((k) => k !== slotKey)
                    : [...member.availableSlots, slotKey];
                  return {
                    ...member,
                    availableSlots: nextSlots,
                    hasSubmittedTime: nextSlots.length > 0,
                  };
                },
                { syncMemberInputs: true }
              );
            }}
            onSetSlots={(slotKeys) => {
              if (activeRoom.isLocked) return;
              updateCurrentMember(
                activeRoom.code,
                currentMember.id,
                (member) => ({
                  ...member,
                  availableSlots: slotKeys,
                  hasSubmittedTime: slotKeys.length > 0,
                }),
                { syncMemberInputs: true }
              );
            }}
            onSaveBudget={(amountVnd) => {
              if (activeRoom.isLocked) return;
              updateCurrentMember(
                activeRoom.code,
                currentMember.id,
                (member) => ({
                  ...member,
                  privateBudgetVnd: amountVnd,
                }),
                { syncMemberInputs: true }
              );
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
            onSavePreferenceVote={(vote: GroupPreferenceVote) => {
              if (!activeRoom || !currentMember) return;
              updateRoom(activeRoom.code, (room) => ({
                ...room,
                members: room.members.map((m) =>
                  m.id === currentMember.id || (user && m.userId === user.uid)
                    ? { ...m, preferenceVote: vote }
                    : m
                ),
              }));
              if (!activeRoom.isDemo && user) {
                void syncRealtimeMemberInputs({
                  roomCode: activeRoom.code,
                  uid: user.uid,
                  displayName: currentMember.nickname,
                  photoURL: currentMember.photoURL || '',
                  swipedCount: Object.keys(currentMember.placeVotes).length,
                  preferenceVote: vote,
                });
              }
            }}
            onLockGroupPreferences={({ area, activities, places }) => {
              if (!activeRoom) return;
              const updated: RoomData = {
                ...activeRoom,
                area,
                activity: activities[0] || activeRoom.activity,
                activities,
                places,
                preferenceVotingStatus: 'locked',
              };
              updateRoom(activeRoom.code, () => updated);
              if (!activeRoom.isDemo && user) {
                void updateSharedRoomPreferences(updated, user.uid);
              }
            }}
            onExpandRoomPlaces={(extraPlaces: PlaceOption[]) => {
              if (!activeRoom || extraPlaces.length === 0) return;
              const existingIds = new Set(activeRoom.places.map((p) => p.id));
              const mergedPlaces = [
                ...activeRoom.places,
                ...extraPlaces.filter((p) => !existingIds.has(p.id)),
              ].slice(0, 60);
              const updated: RoomData = {
                ...activeRoom,
                places: mergedPlaces,
              };
              updateRoom(activeRoom.code, () => updated);
              if (
                !activeRoom.isDemo &&
                user &&
                (activeRoom.ownerId === user.uid || activeRoom.hostId === user.uid)
              ) {
                void updateSharedRoomPreferences(updated, user.uid);
              }
            }}
            onToggleLock={() => {
              if (
                !activeRoom.isDemo &&
                (!user || (activeRoom.ownerId !== user.uid && activeRoom.hostId !== user.uid))
              ) {
                return;
              }
              updateRoom(activeRoom.code, (room) => ({
                ...room,
                isLocked: !room.isLocked,
              }));
            }}
            onConfirmPlan={(plan: ConfirmedPlan) => {
              if (
                !activeRoom.isDemo &&
                (!user || (activeRoom.ownerId !== user.uid && activeRoom.hostId !== user.uid))
              ) {
                return;
              }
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
              if (
                !activeRoom.isDemo &&
                (!user || (activeRoom.ownerId !== user.uid && activeRoom.hostId !== user.uid))
              ) {
                return;
              }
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
              if (!activeRoom.isDemo) return;
              setActiveMemberByRoom((prev) => ({
                ...prev,
                [activeRoom.code]: memberId,
              }));
            }}
            onResetDemo={activeRoom.isDemo ? handleResetDemo : undefined}
            onRequireAuth={() =>
              openAuthModal('Đăng nhập để lưu địa điểm yêu thích vào Hồ sơ cá nhân của bạn.')
            }
            onOpenFeedback={() => setShowFeedbackModal(true)}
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
        onOpenFeedback={() => setShowFeedbackModal(true)}
      />

      {/* Compact Floating Feedback Button — Bottom-Left outside Room (never overlaps Chat or Mobile Bottom Bar) */}
      {view.kind !== 'room' && (
        <button
          type="button"
          onClick={() => setShowFeedbackModal(true)}
          aria-label="Mở khảo sát góp ý Chốt Kèo"
          className="fixed bottom-4 left-4 z-30 min-h-[42px] px-3.5 py-2 rounded-full bg-white hover:bg-orange-50 border border-slate-200 hover:border-orange-300 text-slate-800 hover:text-orange-700 shadow-md text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
        >
          <MessageSquareText className="w-4 h-4 text-orange-600 shrink-0" aria-hidden="true" />
          <span>Góp ý</span>
        </button>
      )}

      {showFeedbackModal && (
        <Suspense fallback={null}>
          <BetaFeedbackModal
            open={showFeedbackModal}
            onClose={() => setShowFeedbackModal(false)}
            defaultExperienceMode={
              view.kind === 'solo'
                ? 'solo'
                : view.kind === 'room' && currentMember
                  ? currentMember.isHost
                    ? 'group_host'
                    : 'group_member'
                  : 'browsing'
            }
            pageContext={view.kind === 'room' ? `room:${view.step}` : view.kind}
            roomCode={view.kind === 'room' && activeRoom ? activeRoom.code : null}
            userUid={user?.uid ?? null}
          />
        </Suspense>
      )}

      {showShareModal && activeRoom && (
        <Suspense fallback={null}>
          <ShareRoomModal room={activeRoom} onClose={() => setShowShareModal(false)} />
        </Suspense>
      )}

      {view.kind === 'room' && activeRoom && currentMember && (
        <RoomChatPopup
          room={activeRoom}
          currentMember={currentMember}
          messages={activeChatMessages}
          open={chatOpen}
          unreadCount={unreadChatCount}
          chatError={realtimeChatError}
          onOpen={() => setChatOpen(true)}
          onClose={() => setChatOpen(false)}
          onSendMessage={async (text) => {
            if (activeRoom.isDemo) {
              const newMsg: RealtimeRoomMessage = {
                id: `demo-msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
                roomCode: activeRoom.code,
                uid: currentMember.id,
                displayName: currentMember.nickname,
                photoURL: currentMember.photoURL || '',
                text,
                createdAtMs: Date.now(),
              };
              setDemoMessagesByRoom((prev) => ({
                ...prev,
                [activeRoom.code]: [...(prev[activeRoom.code] ?? []), newMsg],
              }));
              return;
            }
            if (!user) {
              openAuthModal('Đăng nhập để gửi tin nhắn trong phòng.');
              return;
            }
            await sendRealtimeRoomMessage({
              roomCode: activeRoom.code,
              uid: user.uid,
              displayName: currentMember.nickname,
              photoURL: currentMember.photoURL || profile?.photoURL || user.photoURL || '',
              text,
            });
          }}
          onDeleteMessage={async (messageId) => {
            if (activeRoom.isDemo) {
              setDemoMessagesByRoom((prev) => ({
                ...prev,
                [activeRoom.code]: (prev[activeRoom.code] ?? []).filter((m) => m.id !== messageId),
              }));
              return;
            }
            await deleteRealtimeRoomMessage({
              roomCode: activeRoom.code,
              messageId,
            });
          }}
        />
      )}

      <QuickGuideModal open={showQuickGuide} onClose={handleCloseQuickGuide} />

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
