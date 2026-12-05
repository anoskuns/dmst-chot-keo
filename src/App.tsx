import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { CreateRoomView } from './components/CreateRoomView';
import { Footer } from './components/Footer';
import { HomeView } from './components/HomeView';
import { JoinRoomView } from './components/JoinRoomView';
import { ProfileView } from './components/ProfileView';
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
  generateRoomCode,
  normalizeRoomData,
} from './data/demoData';
import {
  fetchSharedRoomFromFirestore,
  subscribeSharedRoomFromFirestore,
} from './services/firestoreService';
import {
  ActivityType,
  AppView,
  ConfirmedPlan,
  MemberRecord,
  PlaceVoteValue,
  PlannerTabId,
  ProfileTabId,
  RoomData,
  RoomFeatures,
  TripPlannerData,
} from './types/room';
import { buildRoomDays, getEnabledSteps } from './utils/calculations';
import { initializeTripPlannerFromRoom } from './utils/tripPlanner';

const STORAGE_KEY = 'chotkeo_prototype_rooms_v1';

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

  const [activeMemberByRoom, setActiveMemberByRoom] = useState<Record<string, string>>({});
  const [view, setView] = useState<AppView>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const roomParam = params.get('room')?.trim().toUpperCase();
      if (roomParam) {
        return { kind: 'join', prefillCode: roomParam };
      }
    }
    return { kind: 'home' };
  });
  const [showShareModal, setShowShareModal] = useState(false);
  const [authModal, setAuthModal] = useState<AuthModalState>({ open: false });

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

  const activeRoom = view.kind === 'room' ? rooms[view.roomCode] || null : null;
  const activeMemberId = activeRoom ? activeMemberByRoom[activeRoom.code] : undefined;
  const currentMember =
    activeRoom?.members.find((m) => m.id === activeMemberId) || activeRoom?.members[0] || null;

  // Live Firestore subscription when signed-in user is inside an active non-demo room
  const activeNonDemoRoomCode =
    view.kind === 'room' && activeRoom && !activeRoom.isDemo ? activeRoom.code : null;

  useEffect(() => {
    if (!authReady || !user || !activeNonDemoRoomCode) return;
    const unsubscribe = subscribeSharedRoomFromFirestore(
      activeNonDemoRoomCode,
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
    return unsubscribe;
  }, [authReady, user, activeNonDemoRoomCode]);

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

  const handleCreateRoomSubmit = (params: {
    title: string;
    area: string;
    activities: ActivityType[];
    startDateIso: string;
    numDays: number;
    features: RoomFeatures;
    enableTripPlanner: boolean;
    hostNickname: string;
  }): RoomData => {
    const code = generateRoomCode(Object.keys(roomsRef.current));
    const hostId = `member-${Date.now()}`;
    const hostMember: MemberRecord = {
      id: hostId,
      nickname: params.hostNickname,
      userId: user?.uid,
      isHost: true,
      joinedAt: new Date().toISOString(),
      availableSlots: [],
      hasSubmittedTime: false,
      privateBudgetVnd: null,
      placeVotes: {},
    };

    const safeActivities: ActivityType[] =
      params.activities.length > 0 ? params.activities : ['Ăn uống'];

    const newRoom: RoomData = {
      code,
      title: params.title,
      area: params.area,
      activity: safeActivities[0],
      activities: safeActivities,
      enableTimeStep: params.features.time,
      enableTripPlanner: params.enableTripPlanner,
      features: { ...params.features },
      days: buildRoomDays(params.startDateIso, params.numDays),
      places: params.features.places
        ? buildPlacesForCustomRoom(params.area, safeActivities)
        : [],
      members: [hostMember],
      isLocked: false,
      isDemo: false,
      status: 'active',
      confirmedPlan: null,
      tripPlanner: null,
      createdAt: new Date().toISOString(),
      ownerId: user?.uid,
    };

    setRooms((prev) => ({ ...prev, [code]: newRoom }));
    setActiveMemberByRoom((prev) => ({ ...prev, [code]: hostId }));

    if (user) {
      void syncRoomWithAccount(newRoom, 'creator', 'all');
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
    const newMember: MemberRecord = {
      id: newMemberId,
      nickname: nickname.trim(),
      userId: user?.uid,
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
      if (!chosen.userId) {
        nextRoom = {
          ...target,
          members: target.members.map((m) =>
            m.id === memberId ? { ...m, userId: user.uid } : m
          ),
        };
        setRooms((prev) => ({ ...prev, [roomCode]: nextRoom }));
      }
      void syncRoomWithAccount(nextRoom, chosen.isHost ? 'creator' : 'participant', 'all');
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

        {view.kind === 'create' && (
          <CreateRoomView
            onCreateRoomSubmit={handleCreateRoomSubmit}
            onEnterRoom={handleEnterRoom}
            onBackHome={() => setView({ kind: 'home' })}
          />
        )}

        {view.kind === 'join' && (
          <JoinRoomView
            rooms={rooms}
            prefillCode={view.prefillCode}
            initialError={view.errorReason}
            onLookupRemoteRoom={lookupRemoteRoom}
            onJoinAsNewMember={handleJoinAsNewMember}
            onJoinAsExistingMember={handleJoinAsExistingMember}
            onBackHome={() => setView({ kind: 'home' })}
          />
        )}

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
              updateCurrentMember(activeRoom.code, currentMember.id, (member) => ({
                ...member,
                placeVotes: {
                  ...member.placeVotes,
                  [placeId]: vote,
                },
              }));
            }}
            onClearPlaceVote={(placeId: string) => {
              if (activeRoom.isLocked) return;
              updateCurrentMember(activeRoom.code, currentMember.id, (member) => {
                const next = { ...member.placeVotes };
                delete next[placeId];
                return {
                  ...member,
                  placeVotes: next,
                };
              });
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
                confirmedPlan: plan,
              }));
            }}
            onClearConfirmedPlan={() => {
              updateRoom(activeRoom.code, (room) => ({
                ...room,
                isLocked: false,
                confirmedPlan: null,
              }));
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
