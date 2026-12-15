import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Heart,
  Lock,
  Map as MapIcon,
  MapPin,
  MessageSquareText,
  Share2,
  ShieldCheck,
  Unlock,
  Users,
} from 'lucide-react';
import { BRAND_ASSETS } from '../../constants/brandAssets';
import { trackPlaceAnalyticsEvent } from '../../services/publicCatalogService';
import {
  ConfirmedPlaceChoice,
  ConfirmedPlan,
  ConfirmedSlotChoice,
  MemberRecord,
  RealtimeRoomMember,
  RealtimeRoomVote,
  RoomData,
  RoomStepId,
} from '../../types/room';
import {
  buildInviteLink,
  buildShareSummaryText,
  calculateBudgetSummary,
  calculatePlaceSummary,
  calculateTimeSummary,
  copyToClipboard,
  formatPriceRange,
  formatRoomActivities,
  getConfirmedPlaces,
  getConfirmedSlots,
  getMemberCompletionCount,
} from '../../utils/calculations';
import { PlaceImage } from '../PlaceImage';

const MAX_LOCK_CHOICES = 2;

function getLikerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CK';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface ResultsDashboardStepProps {
  room: RoomData;
  currentMember: MemberRecord;
  stepNumber: number;
  realtimeMembers?: RealtimeRoomMember[];
  realtimeVotes?: RealtimeRoomVote[];
  onJumpToStep: (step: RoomStepId) => void;
  onToggleLock: () => void;
  onConfirmPlan: (plan: ConfirmedPlan) => void;
  onClearConfirmedPlan: () => void;
  onSwitchToHost?: () => void;
  onStartTripPlanner?: () => void;
  onOpenFeedback?: () => void;
}

export function ResultsDashboardStep({
  room,
  currentMember,
  stepNumber,
  realtimeMembers = [],
  realtimeVotes = [],
  onJumpToStep,
  onToggleLock,
  onConfirmPlan,
  onClearConfirmedPlan,
  onSwitchToHost,
  onStartTripPlanner,
  onOpenFeedback,
}: ResultsDashboardStepProps) {
  const { time: showTime, budget: showBudget, places: showPlaces } = room.features;

  const timeSummary = useMemo(() => calculateTimeSummary(room), [room]);
  const budgetSummary = useMemo(() => calculateBudgetSummary(room), [room]);
  const placeSummary = useMemo(
    () => calculatePlaceSummary(room, budgetSummary),
    [room, budgetSummary]
  );
  const { completedMembers, totalMembers } = useMemo(
    () => getMemberCompletionCount(room),
    [room]
  );

  // Resolve avatars + names of every member who liked each place (realtime votes + room.members fallback)
  const likersByPlaceId = useMemo(() => {
    const memberPhotoByUid = new Map<string, string>();
    for (const rm of realtimeMembers) {
      if (rm.photoURL) memberPhotoByUid.set(rm.uid, rm.photoURL);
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
          photoURL: vote.photoURL || memberPhotoByUid.get(vote.uid) || '',
        });
      }

      for (const member of room.members) {
        if (member.placeVotes[place.id] !== 'like') continue;
        const dedupKey = member.userId || member.id;
        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);
        list.push({
          key: dedupKey,
          name: member.nickname,
          photoURL:
            member.photoURL ||
            (member.userId ? memberPhotoByUid.get(member.userId) || '' : ''),
        });
      }

      map.set(place.id, list);
    }
    return map;
  }, [room.places, room.members, realtimeMembers, realtimeVotes]);

  const handleTrackOpenMaps = (supabasePlaceId?: string) => {
    if (!supabasePlaceId) return;
    trackPlaceAnalyticsEvent({
      placeId: supabasePlaceId,
      eventType: 'place_open_map',
      roomId: room.code,
    });
  };

  const shareText = useMemo(
    () => buildShareSummaryText(room, timeSummary, budgetSummary, placeSummary),
    [room, timeSummary, budgetSummary, placeSummary]
  );

  // All ranked time slots (sorted by highest availability) so host can choose cleanly
  const rankedSlots = useMemo(() => {
    if (!showTime) return [];
    const list = Object.values(timeSummary.slotStats).filter((s) => s.count > 0);
    if (list.length > 0) {
      return list.sort((a, b) => b.count - a.count);
    }
    return Object.values(timeSummary.slotStats).slice(0, 6);
  }, [showTime, timeSummary.slotStats]);

  const defaultPlaceId = showPlaces
    ? placeSummary.leaders[0]?.place.id || placeSummary.ranked[0]?.place.id || null
    : null;
  const defaultSlotKey = showTime ? rankedSlots[0]?.slotKey || null : null;

  // Selection state: supports 1 to 2 locked places (when places enabled) OR 1 to 2 time slots (when places disabled & time enabled)
  const [selectedPlaceIds, setSelectedPlaceIds] = useState<string[]>(() => {
    const existing = getConfirmedPlaces(room.confirmedPlan).map((p) => p.id);
    if (existing.length > 0) return existing.slice(0, MAX_LOCK_CHOICES);
    return defaultPlaceId ? [defaultPlaceId] : [];
  });

  const [selectedSlotKeys, setSelectedSlotKeys] = useState<string[]>(() => {
    const existing = getConfirmedSlots(room.confirmedPlan).map((s) => s.slotKey);
    if (existing.length > 0) return existing.slice(0, MAX_LOCK_CHOICES);
    return defaultSlotKey ? [defaultSlotKey] : [];
  });

  const [selectionHint, setSelectionHint] = useState<string>('');
  const [justLockedToast, setJustLockedToast] = useState<boolean>(false);
  const [showSecondaryDetails, setShowSecondaryDetails] = useState<boolean>(false);
  const [showPostConfirmDetails, setShowPostConfirmDetails] = useState<boolean>(false);
  const [showAllRankedPlaces, setShowAllRankedPlaces] = useState<boolean>(false);
  const [copyFeedback, setCopyFeedback] = useState<{
    target: 'summary' | 'link';
    ok: boolean;
    message: string;
  } | null>(null);

  const confirmedSectionRef = useRef<HTMLDivElement | null>(null);
  const pendingScrollAfterConfirmRef = useRef<boolean>(false);
  const prevRoomCodeRef = useRef<string>(room.code);

  // Reset local draft selections when switching to another room
  useEffect(() => {
    if (prevRoomCodeRef.current !== room.code) {
      prevRoomCodeRef.current = room.code;
      const existingPlaces = getConfirmedPlaces(room.confirmedPlan).map((p) => p.id);
      setSelectedPlaceIds(
        existingPlaces.length > 0
          ? existingPlaces.slice(0, MAX_LOCK_CHOICES)
          : defaultPlaceId
            ? [defaultPlaceId]
            : []
      );
      const existingSlots = getConfirmedSlots(room.confirmedPlan).map((s) => s.slotKey);
      setSelectedSlotKeys(
        existingSlots.length > 0
          ? existingSlots.slice(0, MAX_LOCK_CHOICES)
          : defaultSlotKey
            ? [defaultSlotKey]
            : []
      );
      setSelectionHint('');
      setJustLockedToast(false);
      setShowAllRankedPlaces(false);
    }
  }, [room.code, room.confirmedPlan, defaultPlaceId, defaultSlotKey]);

  // Keep selected IDs valid if room places or slots update dynamically
  const validSelectedPlaceIds = useMemo(() => {
    if (!showPlaces) return [];
    const validIds = new Set(room.places.map((p) => p.id));
    return selectedPlaceIds.filter((id) => validIds.has(id)).slice(0, MAX_LOCK_CHOICES);
  }, [showPlaces, room.places, selectedPlaceIds]);

  const validSelectedSlotKeys = useMemo(() => {
    if (!showTime) return [];
    return selectedSlotKeys
      .filter((k) => Boolean(timeSummary.slotStats[k]))
      .slice(0, MAX_LOCK_CHOICES);
  }, [showTime, selectedSlotKeys, timeSummary.slotStats]);

  // Auto smooth-scroll to the Confirmed Result + Next Action area right after locking succeeds
  useEffect(() => {
    if (!room.confirmedPlan || !pendingScrollAfterConfirmRef.current) return;
    pendingScrollAfterConfirmRef.current = false;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        const target = confirmedSectionRef.current;
        if (target) {
          const rect = target.getBoundingClientRect();
          const stickyHeaderOffset = 76;
          const destinationY = Math.max(0, window.scrollY + rect.top - stickyHeaderOffset);
          window.scrollTo({
            top: destinationY,
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
          });
        } else {
          window.scrollTo({
            top: 0,
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
          });
        }
      });
    });

    const timer = window.setTimeout(() => setJustLockedToast(false), 4500);
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      window.clearTimeout(timer);
    };
  }, [room.confirmedPlan]);

  // Clear temporary hint gently
  useEffect(() => {
    if (!selectionHint) return;
    const id = window.setTimeout(() => setSelectionHint(''), 3200);
    return () => window.clearTimeout(id);
  }, [selectionHint]);

  const hostMember = room.members.find((m) => m.isHost);
  const isFullTeamDone = totalMembers >= 2 && completedMembers === totalMembers;

  // Compact pending check strictly for the current member
  const myPendingStep: { label: string; step: RoomStepId } | null = useMemo(() => {
    if (showTime && currentMember.availableSlots.length === 0) {
      return { label: 'Bạn chưa chọn khung giờ rảnh', step: 'time' };
    }
    if (showBudget && currentMember.privateBudgetVnd === null) {
      return { label: 'Bạn chưa gửi ngân sách riêng', step: 'budget' };
    }
    if (showPlaces && Object.keys(currentMember.placeVotes).length < room.places.length) {
      return {
        label: `Bạn mới quẹt ${Object.keys(currentMember.placeVotes).length}/${room.places.length} địa điểm`,
        step: 'places',
      };
    }
    return null;
  }, [showTime, showBudget, showPlaces, currentMember, room.places.length]);

  const handleTogglePlaceChoice = (placeId: string) => {
    if (!currentMember.isHost || room.confirmedPlan) return;
    setSelectionHint('');
    setSelectedPlaceIds((prev) => {
      const clean = prev.filter((id) => room.places.some((p) => p.id === id));
      if (clean.includes(placeId)) {
        return clean.filter((id) => id !== placeId);
      }
      if (clean.length >= MAX_LOCK_CHOICES) {
        setSelectionHint('Chỉ chọn tối đa 2 kèo. Bỏ chọn 1 phương án để đổi.');
        return clean;
      }
      return [...clean, placeId];
    });
  };

  const handleToggleSlotChoice = (slotKey: string) => {
    if (!currentMember.isHost || room.confirmedPlan) return;
    setSelectionHint('');
    // When places is OFF, time slots are the primary 1–2 kèo choices; when places is ON, allow 1 primary time slot
    const maxSlots = showPlaces ? 1 : MAX_LOCK_CHOICES;
    setSelectedSlotKeys((prev) => {
      const clean = prev.filter((k) => Boolean(timeSummary.slotStats[k]));
      if (clean.includes(slotKey)) {
        if (maxSlots === 1) return clean; // keep selected when single-slot
        return clean.filter((k) => k !== slotKey);
      }
      if (maxSlots === 1) {
        return [slotKey];
      }
      if (clean.length >= maxSlots) {
        setSelectionHint('Chỉ chọn tối đa 2 khung giờ. Bỏ chọn 1 khung giờ để đổi.');
        return clean;
      }
      return [...clean, slotKey];
    });
  };

  // Effective choices used both for the top Hero preview and when confirming immediately
  // (automatically falls back to Top 1 leaders so the host can confirm anytime even before selecting everything)
  const effectivePlaceIdsForConfirm = useMemo(() => {
    if (!showPlaces) return [];
    if (validSelectedPlaceIds.length > 0) return validSelectedPlaceIds.slice(0, MAX_LOCK_CHOICES);
    return defaultPlaceId ? [defaultPlaceId] : [];
  }, [showPlaces, validSelectedPlaceIds, defaultPlaceId]);

  const effectiveSlotKeysForConfirm = useMemo(() => {
    if (!showTime) return [];
    const maxSlots = showPlaces ? 1 : MAX_LOCK_CHOICES;
    if (validSelectedSlotKeys.length > 0) return validSelectedSlotKeys.slice(0, maxSlots);
    return defaultSlotKey ? [defaultSlotKey] : [];
  }, [showTime, showPlaces, validSelectedSlotKeys, defaultSlotKey]);

  const confirmPreviewSummary = useMemo(() => {
    const parts: string[] = [];
    if (showPlaces) {
      const placeNames = effectivePlaceIdsForConfirm
        .map((id) => room.places.find((p) => p.id === id)?.name)
        .filter((name): name is string => Boolean(name));
      if (placeNames.length > 0) {
        parts.push(placeNames.join(' & '));
      }
    }
    if (showTime) {
      const slotLabels = effectiveSlotKeysForConfirm
        .map((k) => timeSummary.slotStats[k]?.label)
        .filter((label): label is string => Boolean(label));
      if (slotLabels.length > 0) {
        parts.push(slotLabels.join(' & '));
      }
    }
    if (showBudget && budgetSummary.submittedCount > 0) {
      parts.push(`${budgetSummary.displayText}/người`);
    }
    return parts.length > 0 ? parts.join(' · ') : 'Chốt theo dữ liệu hiện có của phòng';
  }, [
    showPlaces,
    showTime,
    showBudget,
    effectivePlaceIdsForConfirm,
    effectiveSlotKeysForConfirm,
    room.places,
    timeSummary.slotStats,
    budgetSummary.submittedCount,
    budgetSummary.displayText,
  ]);

  const handleConfirmSubmit = () => {
    if (!currentMember.isHost) return;

    const chosenPlaces: ConfirmedPlaceChoice[] = showPlaces
      ? effectivePlaceIdsForConfirm
          .map((id) => room.places.find((p) => p.id === id))
          .filter((p): p is NonNullable<typeof p> => Boolean(p))
          .map((p) => ({
            id: p.id,
            name: p.name,
            area: p.area,
            googleMapsUrl: p.googleMapsUrl,
          }))
      : [];

    const chosenSlots: ConfirmedSlotChoice[] = effectiveSlotKeysForConfirm
      .map((k) => timeSummary.slotStats[k])
      .filter((s): s is NonNullable<typeof s> => Boolean(s))
      .map((s) => ({ slotKey: s.slotKey, label: s.label }));

    const chosenBudgetSummary = showBudget
      ? budgetSummary.submittedCount > 0
        ? `${budgetSummary.displayText}/người`
        : 'Chưa có ngân sách chung'
      : null;

    const plan: ConfirmedPlan = {
      slotKey: chosenSlots[0]?.slotKey || null,
      slotLabel:
        chosenSlots.length > 0
          ? chosenSlots.map((s) => s.label).join(' & ')
          : showTime
            ? 'Chưa chốt khung giờ'
            : null,
      placeId: chosenPlaces[0]?.id || null,
      placeName:
        chosenPlaces.length > 0
          ? chosenPlaces.map((p) => p.name).join(' & ')
          : showPlaces
            ? 'Chưa chốt địa điểm'
            : null,
      selectedPlaces: chosenPlaces.length > 0 ? chosenPlaces : undefined,
      selectedSlots: chosenSlots.length > 0 ? chosenSlots : undefined,
      budgetSummary: chosenBudgetSummary,
      confirmedAt: new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      confirmedBy: currentMember.nickname,
    };

    pendingScrollAfterConfirmRef.current = true;
    setJustLockedToast(true);
    setSelectionHint('');
    onConfirmPlan(plan);
  };

  const handleEditConfirmedPlan = () => {
    // Preserve current confirmed choices when re-opening selection
    const prevPlaces = getConfirmedPlaces(room.confirmedPlan).map((p) => p.id);
    if (prevPlaces.length > 0) {
      setSelectedPlaceIds(prevPlaces.slice(0, MAX_LOCK_CHOICES));
    }
    const prevSlots = getConfirmedSlots(room.confirmedPlan).map((s) => s.slotKey);
    if (prevSlots.length > 0) {
      setSelectedSlotKeys(prevSlots.slice(0, MAX_LOCK_CHOICES));
    }
    setShowPostConfirmDetails(false);
    onClearConfirmedPlan();
  };

  const handleCopySummary = async () => {
    const res = await copyToClipboard(shareText);
    setCopyFeedback({ target: 'summary', ...res });
  };

  const handleCopyLink = async () => {
    const res = await copyToClipboard(buildInviteLink(room.code));
    setCopyFeedback({ target: 'link', ...res });
  };

  const confirmedPlaces = useMemo(
    () => getConfirmedPlaces(room.confirmedPlan),
    [room.confirmedPlan]
  );
  const confirmedSlots = useMemo(
    () => getConfirmedSlots(room.confirmedPlan),
    [room.confirmedPlan]
  );

  // Count how many quick summary cells we show
  const activeSummaryCols =
    Number(showTime) + Number(showBudget) + Number(showPlaces && !room.confirmedPlan);

  return (
    <section className="space-y-5 sm:space-y-6">
      {/* Compact Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <p className="text-xs font-semibold text-slate-500">
            <span className="text-orange-600">Bước {stepNumber}</span> · Kết quả ·{' '}
            <span className="font-mono tabular-nums">
              {completedMembers}/{totalMembers}
            </span>{' '}
            đã xong
          </p>
          <h2 className="text-xl sm:text-3xl font-extrabold text-slate-900 font-display leading-tight [text-wrap:balance]">
            {room.title}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            {room.area} · {formatRoomActivities(room)}
          </p>
        </div>

        {isFullTeamDone && !room.confirmedPlan && (
          <img
            src={BRAND_ASSETS.badgeFullTeam}
            alt="Full team đã bình chọn"
            referrerPolicy="no-referrer"
            className="h-10 sm:h-11 w-auto object-contain shrink-0 self-start sm:self-end"
          />
        )}
      </div>

      {/* ============================================================
          STATE A: CONFIRMED RESULT & NEXT-STEP ACTION (Auto-Scroll Target)
         ============================================================ */}
      {room.confirmedPlan && (
        <div
          ref={confirmedSectionRef}
          tabIndex={-1}
          className="scroll-mt-20 bg-white rounded-2xl border border-emerald-200 overflow-hidden focus:outline-none"
        >
          {/* Top Emerald Confirmation Strip */}
          <div className="bg-emerald-900 text-white px-5 py-5 sm:px-6 sm:py-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <img
                  src={BRAND_ASSETS.badgeChotLich}
                  alt="Chốt lịch thành công"
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 sm:w-14 sm:h-14 object-contain shrink-0"
                />
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-semibold text-emerald-200">
                    {justLockedToast ? 'Đã chốt kèo thành công · ' : ''}
                    Chốt bởi {room.confirmedPlan.confirmedBy} lúc {room.confirmedPlan.confirmedAt}
                  </p>
                  <h3 className="text-lg sm:text-2xl font-extrabold font-display leading-snug">
                    {confirmedPlaces.length > 0
                      ? confirmedPlaces.length === 2
                        ? 'Đã chốt 2 phương án đi chơi'
                        : confirmedPlaces[0].name
                      : confirmedSlots.length > 0
                        ? confirmedSlots.map((s) => s.label).join(' & ')
                        : room.confirmedPlan.budgetSummary || room.title}
                  </h3>
                </div>
              </div>

              {currentMember.isHost && (
                <button
                  type="button"
                  onClick={handleEditConfirmedPlan}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap self-start sm:self-auto shrink-0"
                >
                  Đổi lựa chọn
                </button>
              )}
            </div>

            {/* Primary Next Step CTA directly inside viewport after scroll */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
              {room.enableTripPlanner && onStartTripPlanner && (
                <button
                  type="button"
                  onClick={onStartTripPlanner}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all whitespace-nowrap"
                >
                  <MapIcon className="w-4 h-4 shrink-0" />
                  <span>{room.tripPlanner ? 'Mở Trip Planner' : 'Bắt đầu lập lịch trình'}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              )}

              <button
                type="button"
                onClick={handleCopySummary}
                className={`min-h-[46px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                  room.enableTripPlanner && onStartTripPlanner
                    ? 'bg-white/12 hover:bg-white/20 text-white'
                    : 'bg-orange-500 hover:bg-orange-400 text-white font-bold'
                }`}
              >
                {copyFeedback?.target === 'summary' && copyFeedback.ok ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span>Sao chép kết quả</span>
              </button>

              <button
                type="button"
                onClick={handleCopyLink}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                {copyFeedback?.target === 'link' && copyFeedback.ok ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Share2 className="w-4 h-4" />
                )}
                <span>Link phòng</span>
              </button>
            </div>

            {copyFeedback && (
              <p role="status" className="text-xs font-medium text-emerald-100">
                {copyFeedback.message}
              </p>
            )}
          </div>

          {/* Clean Locked Choices Breakdown (1 or 2 venues + Time + Budget) */}
          <div className="divide-y divide-slate-100">
            {showPlaces && confirmedPlaces.length > 0 && (
              <div className="p-5 sm:px-6 space-y-3">
                <p className="text-xs font-semibold text-slate-500">
                  Địa điểm đã chốt ({confirmedPlaces.length}/{MAX_LOCK_CHOICES})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {confirmedPlaces.map((choice, idx) => {
                    const fullPlace = room.places.find((p) => p.id === choice.id);
                    const mapsUrl = choice.googleMapsUrl || fullPlace?.googleMapsUrl;
                    return (
                      <div
                        key={choice.id}
                        className="flex items-center gap-3.5 py-2.5 px-3.5 rounded-xl bg-slate-50 border border-slate-200/80 min-w-0"
                      >
                        {fullPlace && (
                          <div className="w-12 h-12 rounded-lg overflow-hidden bg-slate-200 shrink-0">
                            <PlaceImage place={fullPlace} className="w-full h-full" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-semibold text-emerald-700">
                            Phương án {idx + 1}
                          </p>
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {choice.name}
                          </p>
                          {(fullPlace?.area || choice.area) && (
                            <p className="text-xs text-slate-500 truncate">
                              {fullPlace?.area || choice.area}
                              {fullPlace
                                ? ` · ${formatPriceRange(fullPlace.priceMin, fullPlace.priceMax)}`
                                : ''}
                            </p>
                          )}
                        </div>
                        {mapsUrl && (
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => handleTrackOpenMaps(fullPlace?.supabasePlaceId)}
                            className="min-h-[36px] px-2.5 py-1 rounded-lg text-xs font-semibold text-orange-600 hover:bg-orange-50 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                          >
                            <span>Maps</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Time & Shared Budget Summary Row */}
            {(showTime || showBudget) && (
              <div className="px-5 py-4 sm:px-6 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-8 text-sm">
                {showTime && (
                  <div className="flex items-center gap-2 min-w-0">
                    <CalendarDays className="w-4 h-4 text-orange-600 shrink-0" />
                    <span className="text-slate-500 shrink-0">Thời gian:</span>
                    <span className="font-bold text-slate-900 truncate">
                      {confirmedSlots.length > 0
                        ? confirmedSlots.map((s) => s.label).join(' & ')
                        : room.confirmedPlan.slotLabel || 'Chưa chọn'}
                    </span>
                  </div>
                )}

                {showBudget && room.confirmedPlan.budgetSummary && (
                  <div className="flex items-center gap-2 min-w-0">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span className="text-slate-500 shrink-0">Ngân sách chung:</span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {room.confirmedPlan.budgetSummary}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Collapsible Reference Details (Rankings + Members) */}
            <div className="px-5 py-3.5 sm:px-6 bg-slate-50/60">
              <button
                type="button"
                onClick={() => setShowPostConfirmDetails((prev) => !prev)}
                className="w-full min-h-[38px] flex items-center justify-between text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors"
              >
                <span>
                  Xem chi tiết bình chọn & thành viên ({completedMembers}/{totalMembers})
                </span>
                {showPostConfirmDetails ? (
                  <ChevronUp className="w-4 h-4 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 shrink-0" />
                )}
              </button>

              {showPostConfirmDetails && (
                <div className="pt-4 mt-3 border-t border-slate-200/80 grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {showPlaces && (
                    <div className="lg:col-span-7 space-y-2">
                      <p className="text-xs font-bold text-slate-700">Bảng bình chọn địa điểm</p>
                      <div className="divide-y divide-slate-200/70">
                        {placeSummary.ranked.map((item) => {
                          const isLockedChoice = confirmedPlaces.some((p) => p.id === item.place.id);
                          return (
                            <div
                              key={item.place.id}
                              className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                            >
                              <div className="min-w-0 flex items-center gap-2">
                                <span className="font-mono text-xs text-slate-400 tabular-nums w-6 shrink-0">
                                  {item.likes === 0 ? '—' : `#${item.rank}`}
                                </span>
                                <span className="font-semibold text-slate-900 truncate">
                                  {item.place.name}
                                </span>
                                {isLockedChoice && (
                                  <span className="text-[11px] font-bold text-emerald-700 shrink-0">
                                    · Đã chốt
                                  </span>
                                )}
                              </div>
                              <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums shrink-0">
                                {item.likes} thích
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className={showPlaces ? 'lg:col-span-5 space-y-2' : 'lg:col-span-12 space-y-2'}>
                    <p className="text-xs font-bold text-slate-700">
                      Thành viên ({room.members.length})
                    </p>
                    <div className="divide-y divide-slate-200/70">
                      {room.members.map((member) => {
                        const timeDone = member.availableSlots.length > 0;
                        const budgetDone =
                          member.privateBudgetVnd !== null && member.privateBudgetVnd > 0;
                        const votedPlaces = Object.keys(member.placeVotes).length;
                        const doneAll =
                          (!showTime || timeDone) &&
                          (!showBudget || budgetDone) &&
                          (!showPlaces || votedPlaces >= room.places.length);
                        return (
                          <div
                            key={member.id}
                            className="py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="font-semibold text-slate-900 truncate">
                              {member.nickname}
                              {member.id === currentMember.id ? ' (Bạn)' : ''}
                            </span>
                            <span
                              className={`font-medium shrink-0 ${
                                doneAll ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              {doneAll ? 'Hoàn thành' : 'Chưa xong'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          STATE B: ACTIVE DECISION WORKSPACE (Before Locking)
         ============================================================ */}
      {!room.confirmedPlan && (
        <>
          {/* TOP HERO ACTION CARD — Prominent Green "Chốt kèo ngay" right at the top */}
          {currentMember.isHost ? (
            <div className="rounded-2xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50/90 via-white to-emerald-50/40 p-4 sm:p-5 shadow-xs">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-mono font-bold tabular-nums whitespace-nowrap">
                      {completedMembers}/{totalMembers} người đã xong
                    </span>
                    <span className="text-slate-600 font-medium">
                      Chưa chọn hết vẫn chốt kèo được ngay
                    </span>
                  </div>
                  <p className="text-sm sm:text-base font-bold text-slate-900 leading-snug line-clamp-2">
                    <span className="text-emerald-800">Sắp chốt: </span>
                    {confirmPreviewSummary}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleConfirmSubmit}
                    className="min-h-[52px] sm:min-h-[54px] px-6 sm:px-7 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-base sm:text-lg font-extrabold inline-flex items-center justify-center gap-2.5 active:scale-[0.98] transition-all whitespace-nowrap shadow-md shadow-emerald-600/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
                  >
                    <CheckCircle2 className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
                    <span>
                      {showPlaces && effectivePlaceIdsForConfirm.length === 2
                        ? 'Chốt ngay 2 kèo'
                        : 'Chốt kèo ngay'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleLock}
                    className="min-h-[44px] sm:min-h-[54px] px-4 py-2.5 rounded-2xl bg-white border border-slate-300 text-slate-700 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    {room.isLocked ? (
                      <>
                        <Unlock className="w-4 h-4 shrink-0" />
                        <span>Mở khóa</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4 shrink-0" />
                        <span>Tạm khóa</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <p className="text-xs sm:text-sm text-slate-700 font-medium">
                Chỉ chủ phòng ({hostMember?.nickname || 'Chủ phòng'}) mới có quyền chốt kèo cuối cùng.
              </p>
              {hostMember && onSwitchToHost && (
                <button
                  type="button"
                  onClick={onSwitchToHost}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0"
                >
                  Đổi sang Chủ phòng ({hostMember.nickname})
                </button>
              )}
            </div>
          )}

          {/* Compact Single-Line Pending Nudge (only if current user missed a step) */}
          {myPendingStep && !room.isLocked && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm text-amber-950">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>{myPendingStep.label}.</span>
              </div>
              <button
                type="button"
                onClick={() => onJumpToStep(myPendingStep.step)}
                className="text-xs font-bold text-amber-950 underline underline-offset-4 hover:text-orange-700 self-start sm:self-auto whitespace-nowrap shrink-0"
              >
                Hoàn thành ngay →
              </button>
            </div>
          )}

          {/* Clean Consensus Summary Strip (1 flat white container, subtle dividers, zero nested cards) */}
          {activeSummaryCols > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div
                className={`grid grid-cols-1 ${
                  activeSummaryCols === 2 ? 'md:grid-cols-2' : activeSummaryCols >= 3 ? 'md:grid-cols-3' : ''
                } divide-y md:divide-y-0 md:divide-x divide-slate-100`}
              >
                {showTime && (
                  <div className="p-4 sm:p-5 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-medium text-slate-500">Giờ đông nhất</p>
                      <p className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                        {timeSummary.topSlots[0]
                          ? timeSummary.topSlots[0].label
                          : 'Chưa có phản hồi'}
                      </p>
                      {timeSummary.topSlots[0] && (
                        <p className="text-xs text-emerald-700 font-medium tabular-nums">
                          {timeSummary.topSlots[0].count}/{timeSummary.totalMembers} người rảnh
                          {timeSummary.topSlots.length > 1
                            ? ` · +${timeSummary.topSlots.length - 1} khung đồng hạng`
                            : ''}
                        </p>
                      )}
                    </div>
                    {!room.isLocked && (
                      <button
                        type="button"
                        onClick={() => onJumpToStep('time')}
                        className="text-xs font-semibold text-orange-600 hover:text-orange-700 whitespace-nowrap shrink-0 pt-0.5"
                      >
                        Sửa
                      </button>
                    )}
                  </div>
                )}

                {showBudget && (
                  <div className="p-4 sm:p-5 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-medium text-slate-500">Ngân sách chung</p>
                      <p className="text-base sm:text-lg font-mono font-extrabold text-slate-900 tabular-nums">
                        {budgetSummary.submittedCount > 0 ? budgetSummary.displayText : 'Chưa có'}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {budgetSummary.submittedCount > 0 ? 'mỗi người · ' : ''}
                        {budgetSummary.submittedCount}/{budgetSummary.totalMembers} phản hồi
                      </p>
                    </div>
                    {!room.isLocked && (
                      <button
                        type="button"
                        onClick={() => onJumpToStep('budget')}
                        className="text-xs font-semibold text-orange-600 hover:text-orange-700 whitespace-nowrap shrink-0 pt-0.5"
                      >
                        Sửa
                      </button>
                    )}
                  </div>
                )}

                {showPlaces && (
                  <div className="p-4 sm:p-5 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-medium text-slate-500">Địa điểm dẫn đầu</p>
                      <p className="text-sm sm:text-base font-bold text-slate-900 leading-snug truncate">
                        {placeSummary.leaders[0]
                          ? placeSummary.leaders[0].place.name
                          : 'Chưa có lượt thích'}
                      </p>
                      {placeSummary.leaders[0] && (
                        <p className="text-xs text-emerald-700 font-medium tabular-nums">
                          {placeSummary.leaders[0].likes} lượt thích
                          {placeSummary.leaders.length > 1
                            ? ` · đồng hạng ${placeSummary.leaders.length} quán`
                            : ''}
                        </p>
                      )}
                    </div>
                    {!room.isLocked && (
                      <button
                        type="button"
                        onClick={() => onJumpToStep('places')}
                        className="text-xs font-semibold text-orange-600 hover:text-orange-700 whitespace-nowrap shrink-0 pt-0.5"
                      >
                        Đổi chọn
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MAIN DECISION SURFACE: Top-5 Collapsible Picker */}
          <div className="bg-white rounded-2xl border border-slate-200">
            {/* Decision Header + Selection Counter */}
            <div className="p-4 sm:p-6 border-b border-slate-100 space-y-3 rounded-t-2xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-900 font-display">
                    {showPlaces
                      ? currentMember.isHost
                        ? 'Tùy chỉnh 1 hoặc 2 địa điểm muốn chốt'
                        : 'Kết quả bình chọn địa điểm'
                      : showTime
                        ? currentMember.isHost
                          ? 'Tùy chỉnh 1 hoặc 2 khung giờ muốn chốt'
                          : 'Kết quả bình chọn thời gian'
                        : 'Xác nhận chốt kèo'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {currentMember.isHost
                      ? showPlaces
                        ? 'Mặc định tự chọn phương án dẫn đầu. Chạm bên dưới nếu bạn muốn đổi hoặc chọn tối đa 2 kèo.'
                        : showTime
                          ? 'Mặc định tự chọn khung giờ đông nhất. Chạm bên dưới để đổi nếu muốn.'
                          : 'Xác nhận mức ngân sách chung của nhóm.'
                      : 'Chủ phòng sẽ chọn 1–2 phương án cuối cùng để chốt kèo.'}
                  </p>
                </div>

                {currentMember.isHost && (showPlaces || showTime) && (
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg tabular-nums whitespace-nowrap">
                      Đã chọn{' '}
                      {showPlaces ? validSelectedPlaceIds.length : validSelectedSlotKeys.length}/
                      {MAX_LOCK_CHOICES} kèo
                    </span>
                  </div>
                )}
              </div>

              {selectionHint && (
                <p
                  role="status"
                  className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2"
                >
                  {selectionHint}
                </p>
              )}

              {/* Time Slot Selector when both Places & Time are active */}
              {currentMember.isHost && showPlaces && showTime && rankedSlots.length > 0 && (
                <div className="pt-2 space-y-2">
                  <p className="text-xs font-semibold text-slate-700">Khung giờ dự kiến</p>
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                    {rankedSlots.slice(0, 5).map((slot) => {
                      const active = effectiveSlotKeysForConfirm[0] === slot.slotKey;
                      return (
                        <button
                          key={slot.slotKey}
                          type="button"
                          onClick={() => handleToggleSlotChoice(slot.slotKey)}
                          aria-pressed={active}
                          className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-orange-600 text-white border-orange-600'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                          <span>{slot.label}</span>
                          <span className="font-mono text-[11px] opacity-75 tabular-nums">
                            ({slot.count}/{timeSummary.totalMembers})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Interactive 1–2 Places Picker List (Default Top 5 + Expandable) */}
            {showPlaces && (
              <div className="divide-y divide-slate-100">
                {placeSummary.ranked.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500 text-center">
                    Chưa có địa điểm nào trong phòng.
                  </p>
                ) : (
                  (showAllRankedPlaces
                    ? placeSummary.ranked
                    : placeSummary.ranked.slice(0, 5)
                  ).map((item) => {
                    const selectedIdx = validSelectedPlaceIds.indexOf(item.place.id);
                    const isSelected = selectedIdx !== -1;
                    const isAtLimit =
                      !isSelected && validSelectedPlaceIds.length >= MAX_LOCK_CHOICES;

                    return (
                      <div
                        key={item.place.id}
                        onClick={() => {
                          if (currentMember.isHost) {
                            handleTogglePlaceChoice(item.place.id);
                          }
                        }}
                        role={currentMember.isHost ? 'button' : undefined}
                        tabIndex={currentMember.isHost ? 0 : undefined}
                        aria-pressed={currentMember.isHost ? isSelected : undefined}
                        onKeyDown={(e) => {
                          if (
                            currentMember.isHost &&
                            (e.key === 'Enter' || e.key === ' ')
                          ) {
                            e.preventDefault();
                            handleTogglePlaceChoice(item.place.id);
                          }
                        }}
                        className={`px-4 py-3.5 sm:px-6 sm:py-4 flex items-start sm:items-center gap-3 sm:gap-4 transition-colors ${
                          currentMember.isHost ? 'cursor-pointer select-none' : ''
                        } ${
                          isSelected
                            ? 'bg-emerald-50/75'
                            : isAtLimit && currentMember.isHost
                              ? 'opacity-60 hover:opacity-80'
                              : currentMember.isHost
                                ? 'hover:bg-slate-50'
                                : ''
                        }`}
                      >
                        {/* Selection Checkbox (Host) OR Clean Rank Index (Member) */}
                        {currentMember.isHost ? (
                          <span
                            aria-hidden="true"
                            className={`mt-1 sm:mt-0 w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                              isSelected
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'bg-white border-slate-300'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </span>
                        ) : (
                          <span
                            className={`w-7 text-xs font-mono font-bold tabular-nums shrink-0 pt-1 sm:pt-0 ${
                              item.rank === 1 && item.likes > 0
                                ? 'text-orange-600'
                                : 'text-slate-400'
                            }`}
                          >
                            {item.likes === 0 ? '—' : `#${item.rank}`}
                          </span>
                        )}

                        {/* Thumbnail */}
                        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                          <PlaceImage place={item.place} className="w-full h-full" />
                        </div>

                        {/* Content */}
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`text-xs font-mono font-bold tabular-nums ${
                                  item.rank === 1 && item.likes > 0
                                    ? 'text-orange-600'
                                    : 'text-slate-400'
                                }`}
                              >
                                {item.likes === 0 ? '—' : `#${item.rank}`}
                              </span>
                              <h4 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                                {item.place.name}
                              </h4>
                              {item.rank === 1 && item.likes > 0 && !item.isTiedRank && (
                                <img
                                  src={BRAND_ASSETS.badgeKeoThom}
                                  alt="Kèo thơm"
                                  referrerPolicy="no-referrer"
                                  className="h-5 w-auto object-contain shrink-0"
                                />
                              )}
                            </div>

                            <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-mono font-bold text-slate-900 tabular-nums shrink-0">
                              <Heart
                                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
                                  item.likes > 0
                                    ? 'text-orange-600 fill-orange-600'
                                    : 'text-slate-300'
                                }`}
                              />
                              {item.likes}
                            </span>
                          </div>

                          <p className="text-xs text-slate-500 leading-relaxed">
                            {item.place.area} ·{' '}
                            <span className="font-mono text-slate-700 tabular-nums">
                              {formatPriceRange(item.place.priceMin, item.place.priceMax)}
                            </span>
                            {showBudget && item.budgetFit === 'fit' && (
                              <span className="text-emerald-700 font-semibold"> · Hợp ví</span>
                            )}
                            {showBudget && item.budgetFit === 'over' && (
                              <span className="text-rose-700 font-semibold"> · Vượt ngân sách</span>
                            )}
                          </p>

                          {(() => {
                            const likers = likersByPlaceId.get(item.place.id) ?? [];
                            if (likers.length === 0) return null;
                            return (
                              <div className="flex items-center gap-2 pt-0.5">
                                <div className="flex -space-x-1.5 shrink-0">
                                  {likers.slice(0, 4).map((liker) =>
                                    liker.photoURL ? (
                                      <img
                                        key={liker.key}
                                        src={liker.photoURL}
                                        alt={liker.name}
                                        referrerPolicy="no-referrer"
                                        className="w-5 h-5 rounded-full object-cover border border-white"
                                      />
                                    ) : (
                                      <span
                                        key={liker.key}
                                        className="w-5 h-5 rounded-full bg-orange-100 text-orange-700 text-[9px] font-bold inline-flex items-center justify-center border border-white"
                                      >
                                        {getLikerInitials(liker.name)}
                                      </span>
                                    )
                                  )}
                                </div>
                                <span className="text-[11px] text-slate-500 truncate">
                                  {likers.length <= 3
                                    ? `${likers.map((l) => l.name).join(', ')} đã thích`
                                    : `${likers
                                        .slice(0, 2)
                                        .map((l) => l.name)
                                        .join(', ')} và ${likers.length - 2} người khác đã thích`}
                                </span>
                              </div>
                            );
                          })()}

                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            {isSelected ? (
                              <span className="text-xs font-bold text-emerald-700">
                                Phương án {selectedIdx + 1} · Đã chọn
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">
                                {currentMember.isHost
                                  ? isAtLimit
                                    ? 'Đã đủ 2 kèo'
                                    : 'Chạm để chọn'
                                  : `${item.likes} thích · ${item.skips} bỏ qua`}
                              </span>
                            )}

                            <a
                              href={item.place.googleMapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleTrackOpenMaps(item.place.supabasePlaceId);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600 hover:text-orange-700 whitespace-nowrap py-1"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              <span>Google Maps</span>
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Interactive 1–2 Time Slots Picker (only when Places is OFF & Time is ON) */}
            {!showPlaces && showTime && (
              <div className="divide-y divide-slate-100">
                {rankedSlots.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500 text-center">
                    Chưa có thành viên nào chọn khung giờ rảnh.
                  </p>
                ) : (
                  rankedSlots.slice(0, 8).map((slot) => {
                    const selectedIdx = validSelectedSlotKeys.indexOf(slot.slotKey);
                    const isSelected = selectedIdx !== -1;
                    const isAtLimit =
                      !isSelected && validSelectedSlotKeys.length >= MAX_LOCK_CHOICES;
                    return (
                      <button
                        key={slot.slotKey}
                        type="button"
                        disabled={!currentMember.isHost}
                        onClick={() => handleToggleSlotChoice(slot.slotKey)}
                        aria-pressed={isSelected}
                        className={`w-full px-4 py-3.5 sm:px-6 flex items-center justify-between gap-3 text-left transition-colors ${
                          isSelected
                            ? 'bg-emerald-50/75'
                            : isAtLimit && currentMember.isHost
                              ? 'opacity-60'
                              : currentMember.isHost
                                ? 'hover:bg-slate-50'
                                : ''
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {currentMember.isHost && (
                            <span
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                isSelected
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'bg-white border-slate-300'
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900">{slot.label}</p>
                            <p className="text-xs text-slate-500 truncate">
                              {slot.voters.length > 0
                                ? slot.voters.join(', ')
                                : 'Chưa có ai rảnh'}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-xs sm:text-sm font-mono font-bold text-slate-900 tabular-nums">
                            {slot.count}/{timeSummary.totalMembers} rảnh
                          </p>
                          {isSelected && (
                            <p className="text-[11px] font-bold text-emerald-700">
                              Phương án {selectedIdx + 1}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {/* Expand / Collapse Remaining Places Beyond Top 5 */}
            {showPlaces && placeSummary.ranked.length > 5 && (
              <div className="p-3 sm:px-6 bg-slate-50/70 border-t border-slate-100 rounded-b-2xl flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllRankedPlaces((prev) => !prev)}
                  className="w-full sm:w-auto min-h-[42px] px-4 py-2 rounded-xl bg-white border border-slate-200 hover:border-orange-300 hover:text-orange-700 text-slate-700 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  {showAllRankedPlaces ? (
                    <>
                      <ChevronUp className="w-4 h-4 shrink-0" />
                      <span>Thu gọn về Top 5 địa điểm</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-4 h-4 shrink-0" />
                      <span>Xem thêm {placeSummary.ranked.length - 5} địa điểm khác</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Progressive Disclosure for Secondary Info: Share + Member Progress */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowSecondaryDetails((prev) => !prev)}
              className="w-full px-4 py-3.5 sm:px-6 min-h-[48px] flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors"
            >
              <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-800">
                <Users className="w-4 h-4 text-slate-400 shrink-0" />
                <span>
                  Thành viên ({completedMembers}/{totalMembers} xong) & Chia sẻ tóm tắt
                </span>
              </span>
              {showSecondaryDetails ? (
                <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
              )}
            </button>

            {showSecondaryDetails && (
              <div className="px-4 pb-5 pt-4 sm:px-6 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Member Progress (STRICTLY NO BUDGET NUMBERS SHOWN!) */}
                <div className="lg:col-span-6 space-y-2.5">
                  <h4 className="text-xs font-bold text-slate-600">
                    Tiến độ thành viên ({room.members.length})
                  </h4>
                  <div className="divide-y divide-slate-100">
                    {room.members.map((member) => {
                      const timeDone = member.availableSlots.length > 0;
                      const budgetDone =
                        member.privateBudgetVnd !== null && member.privateBudgetVnd > 0;
                      const votedPlaces = Object.keys(member.placeVotes).length;

                      const parts: Array<{ key: string; label: string; done: boolean }> = [];
                      if (showTime)
                        parts.push({ key: 'time', label: `Giờ ${timeDone ? '✓' : '—'}`, done: timeDone });
                      if (showBudget)
                        parts.push({
                          key: 'budget',
                          label: `Ngân sách ${budgetDone ? '✓' : '—'}`,
                          done: budgetDone,
                        });
                      if (showPlaces) {
                        parts.push({
                          key: 'places',
                          label: `Quán ${votedPlaces}/${room.places.length}`,
                          done: votedPlaces >= room.places.length,
                        });
                      }

                      return (
                        <div
                          key={member.id}
                          className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {member.nickname}
                              {member.id === currentMember.id ? ' (Bạn)' : ''}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {member.isHost ? 'Chủ phòng' : 'Thành viên'}
                            </p>
                          </div>

                          <p className="text-[11px] text-right shrink-0 tabular-nums">
                            {parts.map((st, idx) => (
                              <span key={st.key}>
                                {idx > 0 ? ' · ' : ''}
                                <span
                                  className={
                                    st.done ? 'text-emerald-700 font-medium' : 'text-slate-400'
                                  }
                                >
                                  {st.label}
                                </span>
                              </span>
                            ))}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Share Summary */}
                <div className="lg:col-span-6 space-y-3">
                  <h4 className="text-xs font-bold text-slate-600">Xem trước tin nhắn chia sẻ</h4>
                  <p className="text-xs sm:text-sm text-slate-700 bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 leading-relaxed select-all break-words whitespace-pre-line">
                    {shareText}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleCopySummary}
                      className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      {copyFeedback?.target === 'summary' && copyFeedback.ok ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                      <span>Sao chép tóm tắt</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      {copyFeedback?.target === 'link' && copyFeedback.ok ? (
                        <Check className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                      <span>Link mời</span>
                    </button>
                  </div>
                  {copyFeedback && (
                    <p
                      role="status"
                      className={`text-xs font-medium ${
                        copyFeedback.ok ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {copyFeedback.message}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Calm Beta Feedback Invitation Card right after seeing Results */}
      {onOpenFeedback && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shrink-0 mt-0.5">
              <MessageSquareText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900">
                Nhóm bạn dùng Chốt Kèo thấy ổn không?
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Dành 45 giây góp ý để tụi mình sửa những chỗ còn khựng ngay trong bản tiếp theo.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenFeedback}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-orange-50 hover:bg-orange-100 border border-orange-200 text-orange-800 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <MessageSquareText className="w-4 h-4" />
            <span>Góp ý nhanh</span>
          </button>
        </div>
      )}
    </section>
  );
}
