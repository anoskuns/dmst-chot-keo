import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Heart,
  Image as ImageIcon,
  Lock,
  MapPin,
  PlayCircle,
  RotateCcw,
  Shuffle,
  Trophy,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  GroupPreferenceVote,
  MemberRecord,
  PlaceOption,
  PlaceVoteValue,
  RealtimeRoomMember,
  RealtimeRoomVote,
  RoomData,
  SwipeCardStyle,
} from '../../types/room';
import {
  calculateBudgetSummary,
  calculatePlaceSummary,
  formatPriceRange,
} from '../../utils/calculations';
import {
  fetchPublicCatalog,
  PublicCatalogData,
  rankCatalogPlacesForRoom,
  trackPlaceAnalyticsEvent,
} from '../../services/publicCatalogService';
import { PlaceImage } from '../PlaceImage';
import { PlaceSwipeCard } from '../PlaceSwipeCard';
import { GroupPreferenceVoteCard } from './GroupPreferenceVoteCard';

interface PlaceSwipeStepProps {
  room: RoomData;
  currentMember: MemberRecord;
  stepNumber: number;
  prevStepLabel?: string;
  realtimeMembers?: RealtimeRoomMember[];
  realtimeVotes?: RealtimeRoomVote[];
  onVotePlace: (placeId: string, vote: PlaceVoteValue) => void;
  onClearPlaceVote: (placeId: string) => void;
  onSavePreferenceVote?: (vote: GroupPreferenceVote) => void;
  onLockGroupPreferences?: (params: {
    area: string;
    activities: string[];
    places: PlaceOption[];
  }) => void;
  onExpandRoomPlaces?: (extraPlaces: PlaceOption[]) => void;
  onPrevStep?: () => void;
  onNextStep: () => void;
  onRequireAuth?: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CK';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function shuffleIds(ids: string[]): string[] {
  const arr = [...ids];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function PlaceSwipeStep({
  room,
  currentMember,
  stepNumber,
  prevStepLabel,
  realtimeMembers = [],
  realtimeVotes = [],
  onVotePlace,
  onClearPlaceVote,
  onSavePreferenceVote,
  onLockGroupPreferences,
  onExpandRoomPlaces,
  onPrevStep,
  onNextStep,
  onRequireAuth,
}: PlaceSwipeStepProps) {
  const { user, isFavorited, toggleFavorite } = useAuth();
  const [cardStyle, setCardStyle] = useState<SwipeCardStyle>('static');
  const [sidebarTab, setSidebarTab] = useState<'mine' | 'leaderboard'>('mine');
  const [activeCategoryTab, setActiveCategoryTab] = useState<string>('all');
  const [adminCategoryNames, setAdminCategoryNames] = useState<string[]>([]);
  const [liveCatalog, setLiveCatalog] = useState<PublicCatalogData | null>(null);
  const [hasExpanded, setHasExpanded] = useState(false);
  const [historyIds, setHistoryIds] = useState<string[]>([]);
  const [reviewPlaceId, setReviewPlaceId] = useState<string | null>(null);
  const [exitDirection, setExitDirection] = useState<PlaceVoteValue | null>(null);
  const [deckOrder, setDeckOrder] = useState<string[]>(() => {
    const ids = room.places.map((p) => p.id);
    return room.isDemo ? shuffleIds(ids) : ids;
  });

  useEffect(() => {
    let active = true;
    void fetchPublicCatalog().then((catalog) => {
      if (active && catalog) {
        setLiveCatalog(catalog);
        if (catalog.categories.length > 0) {
          setAdminCategoryNames(catalog.categories.map((c) => c.name));
        }
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const ids = room.places.map((p) => p.id);
    setDeckOrder(room.isDemo ? shuffleIds(ids) : ids);
    setReviewPlaceId(null);
    setHistoryIds([]);
    setExitDirection(null);
    setActiveCategoryTab('all');
    setHasExpanded(false);
  }, [room.code, room.isDemo]);

  // Preserve already-swiped IDs safely whenever room.places updates (e.g. after Group Vote lock or Opt-in Expand)
  useEffect(() => {
    const currentIds = room.places.map((p) => p.id);
    setDeckOrder((prev) => {
      const existingSet = new Set(prev);
      const validExisting = prev.filter((id) => currentIds.includes(id));
      const newlyAdded = currentIds.filter((id) => !existingSet.has(id));
      if (newlyAdded.length === 0 && validExisting.length === prev.length) return prev;
      return [...validExisting, ...newlyAdded];
    });
  }, [room.places]);

  const isWaitingGroupPreferenceVote =
    room.selectionMode === 'group_vote' && room.preferenceVotingStatus !== 'locked';

  const optInExpandedCandidates = useMemo(() => {
    if (isWaitingGroupPreferenceVote || hasExpanded || room.places.length >= 3 || !liveCatalog) {
      return [];
    }
    const existingIds = new Set(room.places.map((p) => p.supabasePlaceId || p.id));
    const ranked = rankCatalogPlacesForRoom(liveCatalog.places, {
      title: room.title,
      area: room.area,
      activities: room.activities,
      catalog: liveCatalog,
      maxCount: 60,
    });
    return ranked.expandedPlaces.filter(
      (p) => !existingIds.has(p.supabasePlaceId || p.id)
    );
  }, [isWaitingGroupPreferenceVote, hasExpanded, room.places, room.title, room.area, room.activities, liveCatalog]);

  const budgetSummary = calculateBudgetSummary(room);
  const placeSummary = calculatePlaceSummary(room, budgetSummary);

  const likersByPlaceId = useMemo(() => {
    const photoByUid = new Map<string, string>();
    for (const rm of realtimeMembers) {
      if (rm.photoURL) photoByUid.set(rm.uid, rm.photoURL);
    }

    const map = new Map<string, Array<{ key: string; name: string; photoURL: string }>>();
    for (const place of room.places) {
      const seen = new Set<string>();
      const list: Array<{ key: string; name: string; photoURL: string }> = [];

      for (const vote of realtimeVotes) {
        if (vote.placeId !== place.id || vote.vote !== 'like') continue;
        if (seen.has(vote.uid)) continue;
        seen.add(vote.uid);
        list.push({
          key: vote.uid,
          name: vote.displayName,
          photoURL: vote.photoURL || photoByUid.get(vote.uid) || '',
        });
      }

      for (const member of room.members) {
        if (member.placeVotes[place.id] !== 'like') continue;
        const k = member.userId || member.id;
        if (seen.has(k)) continue;
        seen.add(k);
        list.push({
          key: k,
          name: member.nickname,
          photoURL: member.photoURL || (member.userId ? photoByUid.get(member.userId) || '' : ''),
        });
      }

      map.set(place.id, list);
    }
    return map;
  }, [room.places, room.members, realtimeMembers, realtimeVotes]);

  const orderedPlaces = useMemo(() => {
    const map = new Map(room.places.map((p) => [p.id, p]));
    const list = deckOrder
      .map((id) => map.get(id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
    for (const p of room.places) {
      if (!deckOrder.includes(p.id)) list.push(p);
    }
    return list;
  }, [room.places, deckOrder]);

  const placeMatchesCategory = (place: (typeof orderedPlaces)[number], catName: string): boolean => {
    const target = catName.trim().toLowerCase();
    if (!target) return true;
    if (place.category.trim().toLowerCase() === target) return true;
    return Boolean(
      place.categoryNames?.some((cn) => cn.trim().toLowerCase() === target)
    );
  };

  const categoryTabs = useMemo(() => {
    const counts = new Map<string, number>();
    const orderedNames: string[] = [];
    const seenLower = new Set<string>();

    const registerName = (name: string) => {
      const clean = name.trim();
      if (!clean) return;
      const lower = clean.toLowerCase();
      if (seenLower.has(lower)) return;
      seenLower.add(lower);
      orderedNames.push(clean);
    };

    for (const name of adminCategoryNames) registerName(name);
    for (const name of room.activities || []) registerName(name);
    for (const p of orderedPlaces) {
      if (p.categoryNames && p.categoryNames.length > 0) {
        p.categoryNames.forEach(registerName);
      } else {
        registerName(p.category);
      }
    }

    for (const name of orderedNames) {
      const matched = orderedPlaces.filter((p) => placeMatchesCategory(p, name)).length;
      if (matched > 0) counts.set(name, matched);
    }

    return orderedNames
      .filter((name) => (counts.get(name) ?? 0) > 0)
      .map((name) => ({ name, count: counts.get(name) ?? 0 }));
  }, [adminCategoryNames, room.activities, orderedPlaces]);

  const filteredOrderedPlaces = useMemo(() => {
    if (activeCategoryTab === 'all') return orderedPlaces;
    return orderedPlaces.filter((p) => placeMatchesCategory(p, activeCategoryTab));
  }, [orderedPlaces, activeCategoryTab]);

  const totalPlaces = orderedPlaces.length;
  const votedPlaces = orderedPlaces.filter((p) => Boolean(currentMember.placeVotes[p.id]));
  const unvotedPlaces = filteredOrderedPlaces.filter((p) => !currentMember.placeVotes[p.id]);
  const totalUnvotedCount = orderedPlaces.filter((p) => !currentMember.placeVotes[p.id]).length;
  const votedCount = votedPlaces.length;

  const activePlace = reviewPlaceId
    ? orderedPlaces.find((p) => p.id === reviewPlaceId) || unvotedPlaces[0] || null
    : unvotedPlaces[0] || null;

  const upcomingStack = unvotedPlaces
    .filter((p) => p.id !== activePlace?.id)
    .slice(0, 2);

  const activePlaceStat = activePlace
    ? placeSummary.ranked.find((r) => r.place.id === activePlace.id)
    : null;

  // Preload the next 2 upcoming card images for zero-stutter mobile swiping
  useEffect(() => {
    for (const nextPlace of upcomingStack) {
      if (nextPlace.imageUrl) {
        const img = new Image();
        img.src = nextPlace.imageUrl;
      }
    }
  }, [upcomingStack]);

  // Record real place_impression when a Supabase place enters the top of the deck
  useEffect(() => {
    if (!activePlace?.supabasePlaceId) return;
    trackPlaceAnalyticsEvent({
      placeId: activePlace.supabasePlaceId,
      eventType: 'place_impression',
      roomId: room.isDemo ? null : room.code,
    });
  }, [activePlace?.supabasePlaceId, room.code, room.isDemo]);

  const handleCardVote = (placeId: string, vote: PlaceVoteValue) => {
    if (room.isLocked) return;
    const votedTarget = room.places.find((p) => p.id === placeId);
    if (votedTarget?.supabasePlaceId) {
      trackPlaceAnalyticsEvent({
        placeId: votedTarget.supabasePlaceId,
        eventType: vote === 'like' ? 'place_like' : 'place_skip',
        roomId: room.isDemo ? null : room.code,
      });
    }
    setExitDirection(vote);
    onVotePlace(placeId, vote);
    setHistoryIds((prev) => [...prev.filter((id) => id !== placeId), placeId]);
    if (reviewPlaceId === placeId) {
      setReviewPlaceId(null);
    }
  };

  const handleUndo = () => {
    if (room.isLocked || historyIds.length === 0) return;
    const lastId = historyIds[historyIds.length - 1];
    setExitDirection(null);
    setHistoryIds((prev) => prev.slice(0, -1));
    onClearPlaceVote(lastId);
    setReviewPlaceId(lastId);
  };

  const handleReshuffleRemaining = () => {
    setExitDirection(null);
    setDeckOrder((prev) => {
      const voted = prev.filter((id) => Boolean(currentMember.placeVotes[id]));
      const unvoted = shuffleIds(prev.filter((id) => !currentMember.placeVotes[id]));
      return [...voted, ...unvoted];
    });
    setReviewPlaceId(null);
  };

  // Smooth keyboard swiping on desktop
  useEffect(() => {
    if (room.isLocked || !activePlace) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleCardVote(activePlace.id, 'like');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleCardVote(activePlace.id, 'skip');
      } else if ((e.key === 'z' || e.key === 'Z') && historyIds.length > 0) {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePlace, room.isLocked, historyIds.length]);

  if (isWaitingGroupPreferenceVote && onSavePreferenceVote && onLockGroupPreferences) {
    return (
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-orange-600 tabular-nums">
              Bước {stepNumber} · Bình chọn Khu vực & Món/Hoạt động
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display">
              Chốt ý định cùng cả nhóm
            </h2>
          </div>
          {onPrevStep && prevStepLabel && (
            <button
              type="button"
              onClick={onPrevStep}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 inline-flex items-center gap-1.5 self-start sm:self-auto"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Quay lại {prevStepLabel}</span>
            </button>
          )}
        </div>

        <GroupPreferenceVoteCard
          room={room}
          currentMember={currentMember}
          onSavePreferenceVote={onSavePreferenceVote}
          onLockGroupPreferences={onLockGroupPreferences}
        />
      </section>
    );
  }

  return (
    <section className="space-y-6">
      {/* Opt-In Controlled Expansion Banner when < 3 strict matches exist */}
      {optInExpandedCandidates.length > 0 && onExpandRoomPlaces && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/85 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-amber-900">
            <strong>Đang lọc chặt theo đúng món/khu vực:</strong> Hiện có{' '}
            <strong>{room.places.length} quán</strong> khớp chính xác. Bạn có muốn mở rộng thêm{' '}
            <strong>{optInExpandedCandidates.length} quán cùng nhóm</strong> ở khu vực này không?
          </div>
          <button
            type="button"
            onClick={() => {
              setHasExpanded(true);
              onExpandRoomPlaces(optInExpandedCandidates);
            }}
            className="h-9 px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
          >
            Mở rộng thêm quán cùng nhóm (+{optInExpandedCandidates.length})
          </button>
        </div>
      )}

      {/* Header + Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-orange-600 tabular-nums">
            Bước {stepNumber} · {votedCount}/{totalPlaces} địa điểm
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display">
            Quẹt chọn địa điểm
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Kiểu thẻ địa điểm"
            className="inline-flex items-center p-1 bg-slate-200/75 rounded-xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={cardStyle === 'static'}
              onClick={() => setCardStyle('static')}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                cardStyle === 'static'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ImageIcon className="w-4 h-4" />
              <span>Thẻ ảnh</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={cardStyle === 'video'}
              onClick={() => setCardStyle('video')}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                cardStyle === 'video'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <PlayCircle className="w-4 h-4" />
              <span>Video review</span>
            </button>
          </div>

          {!room.isLocked && activePlace && (
            <button
              type="button"
              onClick={handleReshuffleRemaining}
              className="min-h-[42px] px-3.5 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 active:scale-[0.98] transition-all whitespace-nowrap"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>Xáo thẻ</span>
            </button>
          )}
        </div>
      </div>

      {room.isLocked && (
        <div className="rounded-2xl bg-slate-100 border border-slate-200 p-3.5 flex items-center gap-2.5 text-sm text-slate-700">
          <Lock className="w-4 h-4 text-slate-600 shrink-0" />
          <span>Bình chọn đã khóa.</span>
        </div>
      )}

      {/* Dynamic Category Filter Tabs (Synced with Admin Categories) */}
      {categoryTabs.length > 1 && (
        <div
          role="tablist"
          aria-label="Lọc theo loại hoạt động"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeCategoryTab === 'all'}
            onClick={() => {
              setActiveCategoryTab('all');
              setReviewPlaceId(null);
            }}
            className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all whitespace-nowrap shrink-0 ${
              activeCategoryTab === 'all'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Tất cả ({totalPlaces})
          </button>
          {categoryTabs.map((tab) => {
            const selected = activeCategoryTab === tab.name;
            return (
              <button
                key={tab.name}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  setActiveCategoryTab(tab.name);
                  setReviewPlaceId(null);
                }}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all whitespace-nowrap shrink-0 ${
                  selected
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-orange-50 hover:border-orange-200 hover:text-orange-700'
                }`}
              >
                {tab.name} ({tab.count})
              </button>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: True Layered Stacked Swipe Deck */}
        <div className="lg:col-span-7 max-w-[430px] w-full mx-auto lg:mx-0 space-y-5">
          {/* Smooth Slim Progress Track */}
          <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full bg-orange-600 rounded-full transition-all duration-300 ease-out"
              style={{
                width: `${totalPlaces > 0 ? Math.round((votedCount / totalPlaces) * 100) : 0}%`,
              }}
            />
          </div>

          {activePlace ? (
            <div className="space-y-6">
              {/* Layered Card Stack Container */}
              <div className="relative pt-1 pb-5">
                {/* Depth cards peeking cleanly underneath */}
                {upcomingStack
                  .slice()
                  .reverse()
                  .map((peekPlace, revIdx) => {
                    const depth = upcomingStack.length - revIdx;
                    return (
                      <div
                        key={peekPlace.id}
                        aria-hidden="true"
                        style={{
                          transform: `translateY(${depth * 11}px) scale(${1 - depth * 0.045})`,
                          opacity: depth === 1 ? 0.85 : 0.45,
                        }}
                        className="pointer-events-none absolute inset-x-0 top-1 bottom-5 rounded-[28px] overflow-hidden bg-slate-900 border border-slate-200/70 shadow-md transition-all duration-300"
                      >
                        <PlaceImage place={peekPlace} className="w-full h-full opacity-80" />
                        <div className="absolute inset-0 bg-slate-950/35" />
                      </div>
                    );
                  })}

                {/* Active Interactive Card */}
                <div className="relative z-10">
                  <AnimatePresence mode="popLayout" initial={false} custom={exitDirection}>
                    <PlaceSwipeCard
                      key={`${activePlace.id}-${cardStyle}`}
                      place={activePlace}
                      cardStyle={cardStyle}
                      likes={activePlaceStat?.likes ?? 0}
                      budgetFit={activePlaceStat?.budgetFit ?? 'unknown'}
                      currentVote={currentMember.placeVotes[activePlace.id]}
                      isLocked={room.isLocked}
                      isBookmarked={Boolean(user && isFavorited('place', activePlace.id))}
                      onToggleBookmark={() => {
                        if (!user) {
                          onRequireAuth?.();
                          return;
                        }
                        toggleFavorite({
                          itemType: 'place',
                          itemId: activePlace.id,
                          title: activePlace.name,
                          subtitle: formatPriceRange(activePlace.priceMin, activePlace.priceMax),
                          area: activePlace.area,
                          imageUrl: activePlace.imageUrl,
                          googleMapsUrl: activePlace.googleMapsUrl,
                          roomCode: room.isDemo ? '' : room.code,
                        });
                      }}
                      onOpenMap={() => {
                        if (activePlace.supabasePlaceId) {
                          trackPlaceAnalyticsEvent({
                            placeId: activePlace.supabasePlaceId,
                            eventType: 'place_open_map',
                            roomId: room.isDemo ? null : room.code,
                          });
                        }
                      }}
                      onVote={(vote) => handleCardVote(activePlace.id, vote)}
                    />
                  </AnimatePresence>
                </div>
              </div>

              {/* Sculpted Tactile Action Dock */}
              <div className="flex items-center justify-center gap-4 pt-1">
                <button
                  type="button"
                  disabled={room.isLocked}
                  onClick={() => handleCardVote(activePlace.id, 'skip')}
                  aria-label="Bỏ qua địa điểm này"
                  className="w-16 h-16 rounded-full bg-white border border-slate-200 text-rose-600 shadow-md hover:shadow-lg hover:border-rose-300 hover:bg-rose-50 hover:scale-105 active:scale-95 disabled:opacity-40 inline-flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                >
                  <X className="w-7 h-7 stroke-[2.5]" />
                </button>

                <button
                  type="button"
                  disabled={room.isLocked || historyIds.length === 0}
                  onClick={handleUndo}
                  aria-label="Hoàn tác lượt quẹt gần nhất"
                  className="w-12 h-12 rounded-full bg-white border border-slate-200 text-slate-600 shadow-sm hover:bg-slate-100 hover:text-slate-900 hover:scale-105 active:scale-95 disabled:opacity-35 inline-flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                >
                  <RotateCcw className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  disabled={room.isLocked}
                  onClick={() => handleCardVote(activePlace.id, 'like')}
                  aria-label="Thích địa điểm này"
                  className="w-16 h-16 rounded-full bg-orange-600 text-white shadow-lg shadow-orange-600/25 hover:bg-orange-700 hover:scale-105 active:scale-95 disabled:opacity-40 inline-flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
                >
                  <Heart className="w-7 h-7 fill-white" />
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Check className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 font-display">
                {activeCategoryTab !== 'all' && totalUnvotedCount > 0
                  ? `Đã quẹt xong mục "${activeCategoryTab}"`
                  : `Đã quẹt xong ${totalPlaces} quán`}
              </h3>
              {activeCategoryTab !== 'all' && totalUnvotedCount > 0 ? (
                <button
                  type="button"
                  onClick={() => setActiveCategoryTab('all')}
                  className="min-h-[48px] px-6 py-3 rounded-2xl bg-orange-600 text-white font-semibold text-base inline-flex items-center justify-center gap-2 hover:bg-orange-700 active:scale-[0.98] transition-all"
                >
                  <span>Xem tất cả ({totalUnvotedCount} còn lại)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onNextStep}
                  className="min-h-[48px] px-6 py-3 rounded-2xl bg-orange-600 text-white font-semibold text-base inline-flex items-center justify-center gap-2 hover:bg-orange-700 active:scale-[0.98] transition-all"
                >
                  <span>Xem kết quả</span>
                  <ArrowRight className="w-5 h-5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right: My Choices + Live Group Leaderboard */}
        <aside className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-5 space-y-4">
          {!room.isDemo ? (
            <div className="flex items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Chế độ danh sách"
                className="inline-flex items-center p-1 bg-slate-100 rounded-xl"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={sidebarTab === 'mine'}
                  onClick={() => setSidebarTab('mine')}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                    sidebarTab === 'mine'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Lựa chọn của bạn ({votedCount}/{totalPlaces})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sidebarTab === 'leaderboard'}
                  onClick={() => setSidebarTab('leaderboard')}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-all whitespace-nowrap ${
                    sidebarTab === 'leaderboard'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5 text-orange-600" />
                  <span>Xếp hạng nhóm</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Lựa chọn của bạn</h3>
              <span className="text-xs font-mono font-semibold text-slate-500 tabular-nums">
                {votedCount}/{totalPlaces}
              </span>
            </div>
          )}

          {!room.isDemo && sidebarTab === 'leaderboard' ? (
            placeSummary.ranked.filter((r) => r.likes > 0).length === 0 ? (
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-7 text-center text-sm text-slate-500">
                Chưa có lượt thích nào từ nhóm. Quẹt phải để khởi động bảng xếp hạng!
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {placeSummary.ranked
                  .filter((r) => r.likes > 0)
                  .slice(0, 8)
                  .map((item) => {
                    const likers = likersByPlaceId.get(item.place.id) ?? [];
                    return (
                      <div
                        key={item.place.id}
                        className="py-3 first:pt-1 last:pb-1 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1 flex items-start gap-2.5">
                          <span
                            className={`text-xs font-mono font-bold tabular-nums w-5 pt-1 shrink-0 ${
                              item.rank === 1 ? 'text-orange-600' : 'text-slate-400'
                            }`}
                          >
                            #{item.rank}
                          </span>
                          <div className="w-11 h-11 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                            <PlaceImage place={item.place} className="w-full h-full" />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {item.place.name}
                            </p>
                            <div className="flex items-center gap-1.5">
                              <div className="flex -space-x-1.5 shrink-0">
                                {likers.slice(0, 4).map((liker) =>
                                  liker.photoURL ? (
                                    <img
                                      key={liker.key}
                                      src={liker.photoURL}
                                      alt={liker.name}
                                      referrerPolicy="no-referrer"
                                      className="w-4 h-4 rounded-full object-cover border border-white"
                                    />
                                  ) : (
                                    <span
                                      key={liker.key}
                                      className="w-4 h-4 rounded-full bg-orange-100 text-orange-700 text-[8px] font-bold inline-flex items-center justify-center border border-white"
                                    >
                                      {getInitials(liker.name)}
                                    </span>
                                  )
                                )}
                              </div>
                              <span className="text-[11px] font-mono font-semibold text-orange-600 tabular-nums">
                                {item.likes} thích
                              </span>
                            </div>
                          </div>
                        </div>

                        <a
                          href={item.place.googleMapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            if (item.place.supabasePlaceId) {
                              trackPlaceAnalyticsEvent({
                                placeId: item.place.supabasePlaceId,
                                eventType: 'place_open_map',
                                roomId: room.code,
                              });
                            }
                          }}
                          aria-label={`Mở Google Maps ${item.place.name}`}
                          className="min-w-[36px] min-h-[36px] rounded-lg text-slate-500 hover:text-orange-600 hover:bg-orange-50 inline-flex items-center justify-center transition-colors shrink-0"
                        >
                          <MapPin className="w-4 h-4" />
                        </a>
                      </div>
                    );
                  })}
              </div>
            )
          ) : votedPlaces.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-7 text-center text-sm text-slate-500">
              Chưa chọn quán nào
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {votedPlaces.map((place) => {
                const vote = currentMember.placeVotes[place.id];
                const isLike = vote === 'like';
                return (
                  <motion.div
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    key={place.id}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => setReviewPlaceId(place.id)}
                      className="min-w-0 text-left flex-1 flex items-center gap-3 group"
                    >
                      <div className="w-12 h-12 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                        <PlaceImage place={place} className="w-full h-full" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate group-hover:text-orange-600 transition-colors">
                          {place.name}
                        </p>
                        <p className="text-xs font-mono text-slate-500 tabular-nums">
                          {formatPriceRange(place.priceMin, place.priceMax)}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={place.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          if (place.supabasePlaceId) {
                            trackPlaceAnalyticsEvent({
                              placeId: place.supabasePlaceId,
                              eventType: 'place_open_map',
                              roomId: room.isDemo ? null : room.code,
                            });
                          }
                        }}
                        aria-label={`Maps ${place.name}`}
                        className="min-w-[36px] min-h-[36px] rounded-lg text-slate-500 hover:text-orange-600 hover:bg-orange-50 inline-flex items-center justify-center transition-colors"
                      >
                        <MapPin className="w-4 h-4" />
                      </a>

                      <button
                        type="button"
                        disabled={room.isLocked}
                        onClick={() => handleCardVote(place.id, isLike ? 'skip' : 'like')}
                        className={`min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap ${
                          isLike
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {isLike ? 'Thích' : 'Bỏ qua'}
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </aside>
      </div>

      {/* Footer Navigation (Desktop only; Mobile uses fixed bottom app bar) */}
      <div className="hidden sm:flex sm:items-center justify-between gap-3 pt-2">
        {onPrevStep && prevStepLabel ? (
          <button
            type="button"
            onClick={onPrevStep}
            className="min-h-[48px] px-5 py-3 rounded-2xl bg-white border border-slate-300 text-slate-700 font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-slate-50 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{prevStepLabel}</span>
          </button>
        ) : (
          <div />
        )}

        <button
          type="button"
          onClick={onNextStep}
          className="min-h-[48px] px-6 py-3 rounded-2xl bg-slate-900 text-white font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2 hover:bg-slate-800 active:scale-[0.98] transition-all whitespace-nowrap"
        >
          <span>Kết quả</span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </section>
  );
}
