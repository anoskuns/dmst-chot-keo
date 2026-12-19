import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Check,
  Copy,
  Heart,
  HelpCircle,
  Loader2,
  Map as MapIcon,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { buildCategoryTree, CATEGORY_OPTIONS } from '../constants/placeTaxonomy';
import { AREA_PRESETS, DEFAULT_ROOM_FEATURES, getMatchedPlaceCount } from '../data/demoData';
import { RoomQrCode } from './RoomQrCode';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchPublicCatalog,
  PublicCatalogData,
  rankCatalogPlacesForRoom,
} from '../services/publicCatalogService';
import {
  ActivityType,
  DEFAULT_ACTIVITIES,
  RoomData,
  RoomFeatures,
  RoomPriceTier,
  SelectionMode,
  TimePeriod,
} from '../types/room';
import { extractIntentFromTitle } from '../utils/placeRanking';
import {
  buildInviteLink,
  copyToClipboard,
  formatRoomActivities,
  shareInviteLink,
  TIME_PERIODS,
} from '../utils/calculations';
import { ScheduleSetupPicker } from './ScheduleSetupPicker';
import { SelectionModeIntroModal } from './SelectionModeIntroModal';
import { TripPlannerIntroModal } from './TripPlannerIntroModal';

const GROUP_VOTE_INTRO_SEEN_KEY = 'chotkeo_group_vote_intro_seen_v1';

function getDefaultUpcomingDateIsos(count = 3): string[] {
  const base = new Date();
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const dt = new Date(base);
    dt.setDate(base.getDate() + i);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    out.push(`${y}-${m}-${d}`);
  }
  return out;
}

type PriceTierOption = RoomPriceTier;

interface CreateRoomViewProps {
  onCreateRoomSubmit: (params: {
    title: string;
    area: string;
    activities: ActivityType[];
    selectionMode?: SelectionMode;
    tags?: string[];
    priceTier: PriceTierOption;
    maxPriceVnd?: number | null;
    selectedDates: string[];
    useTimeSlots: boolean;
    timeSlots: TimePeriod[];
    features: RoomFeatures;
    enableTripPlanner: boolean;
    hostNickname: string;
  }) => Promise<RoomData> | RoomData;
  onEnterRoom: (roomCode: string) => void;
  onBackHome: () => void;
}

type FeatureCardKey = keyof RoomFeatures | 'tripPlanner';

const ACTIVITIES: ActivityType[] = DEFAULT_ACTIVITIES;

const CORE_FEATURE_CARDS: Array<{
  key: keyof RoomFeatures;
  label: string;
  icon: typeof CalendarDays;
}> = [
  { key: 'time', label: 'Heatmap giờ rảnh', icon: CalendarDays },
  { key: 'budget', label: 'Ngân sách của bạn', icon: ShieldCheck },
  { key: 'places', label: 'Quẹt địa điểm', icon: Heart },
];

export function CreateRoomView({
  onCreateRoomSubmit,
  onEnterRoom,
  onBackHome,
}: CreateRoomViewProps) {
  const { user, profile } = useAuth();
  const [title, setTitle] = useState('');
  const [selectionMode, setSelectionMode] = useState<SelectionMode>('preset');
  const [selectedAreas, setSelectedAreas] = useState<string[]>([]);
  const [areaNotice, setAreaNotice] = useState('');
  const [activities, setActivities] = useState<ActivityType[]>(['Ăn uống']);
  const [activityNotice, setActivityNotice] = useState('');
  const [features, setFeatures] = useState<RoomFeatures>({ ...DEFAULT_ROOM_FEATURES });
  const [featureNotice, setFeatureNotice] = useState('');
  const [selectedDates, setSelectedDates] = useState<string[]>(() => getDefaultUpcomingDateIsos(3));
  const [useTimeSlots, setUseTimeSlots] = useState(true);
  const [timeSlots, setTimeSlots] = useState<TimePeriod[]>(() => [...TIME_PERIODS]);
  const [enableTripPlanner, setEnableTripPlanner] = useState(false);
  const [showTripPlannerIntro, setShowTripPlannerIntro] = useState(false);
  const [selectionIntroModal, setSelectionIntroModal] = useState<{
    open: boolean;
    mode: SelectionMode;
  }>({ open: false, mode: 'preset' });
  const [hostNickname, setHostNickname] = useState(
    () => profile?.displayName || user?.displayName || ''
  );

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [createdRoom, setCreatedRoom] = useState<RoomData | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<{
    target: 'link' | 'code' | 'share';
    ok: boolean;
    message: string;
  } | null>(null);

  const [catalog, setCatalog] = useState<PublicCatalogData | null>(null);

  const titleSectionRef = useRef<HTMLDivElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const areaSectionRef = useRef<HTMLDivElement | null>(null);
  const datesSectionRef = useRef<HTMLDivElement | null>(null);
  const nicknameSectionRef = useRef<HTMLDivElement | null>(null);
  const nicknameInputRef = useRef<HTMLInputElement | null>(null);

  // Always jump cleanly to top when room is created so user immediately sees centered invite card
  useEffect(() => {
    if (!createdRoom) return;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    const raf = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [createdRoom]);

  useEffect(() => {
    let active = true;
    void fetchPublicCatalog(false).then((data) => {
      if (active && data) setCatalog(data);
    });
    return () => {
      active = false;
    };
  }, []);

  const areaPresets = useMemo(
    () => (catalog && catalog.areas.length > 0 ? catalog.areas.map((a) => a.name) : AREA_PRESETS),
    [catalog]
  );

  const categoryTree = useMemo(() => {
    if (catalog && catalog.categories.length > 0) {
      const tree = buildCategoryTree(catalog.categories);
      if (tree.some((node) => node.children.length > 0)) {
        return tree.map((node) => ({
          parentName: node.parent.name,
          parentSlug: node.parent.slug,
          children: node.children.map((c) => ({ name: c.name, slug: c.slug })),
        }));
      }
    }
    return CATEGORY_OPTIONS.map((p) => ({
      parentName: p.label,
      parentSlug: p.slug,
      children: p.subCategories.map((s) => ({ name: s.label, slug: s.slug })),
    }));
  }, [catalog]);

  const detectedTitleIntent = useMemo(
    () =>
      extractIntentFromTitle(
        title,
        catalog?.areas ?? [],
        catalog?.categories ?? [],
        catalog?.tags ?? []
      ),
    [title, catalog]
  );

  const hasDetectedIntent =
    detectedTitleIntent.detectedAreaNames.length > 0 ||
    detectedTitleIntent.detectedCategoryNames.length > 0;

  const handleApplyDetectedIntent = () => {
    setSelectionMode('preset');
    if (detectedTitleIntent.detectedAreaNames.length > 0) {
      const matchedAreas = detectedTitleIntent.detectedAreaNames
        .filter((name) => areaPresets.includes(name))
        .slice(0, 2);
      if (matchedAreas.length > 0) {
        setSelectedAreas(matchedAreas);
        setErrors((prev) => ({ ...prev, area: '' }));
      }
    }
    if (detectedTitleIntent.detectedCategoryNames.length > 0) {
      setActivities(detectedTitleIntent.detectedCategoryNames.slice(0, 4));
    }
  };

  const combinedAreaLabel = useMemo(() => selectedAreas.join(' · '), [selectedAreas]);

  const matchedRanking = useMemo(() => {
    if (!catalog) return null;
    return rankCatalogPlacesForRoom(catalog.places, {
      title,
      area: combinedAreaLabel,
      activities,
      catalog,
      maxCount: 60,
    });
  }, [catalog, title, combinedAreaLabel, activities]);

  const matchedPlaceCount = useMemo(() => {
    if (matchedRanking) return matchedRanking.primaryPlaces.length;
    return getMatchedPlaceCount(activities);
  }, [matchedRanking, activities]);

  const activeFeatureCount =
    Number(features.time) +
    Number(features.budget) +
    Number(features.places) +
    Number(enableTripPlanner);

  const isDefaultFeatures =
    features.time &&
    features.budget &&
    features.places &&
    !enableTripPlanner;

  const handleToggleArea = (preset: string) => {
    setAreaNotice('');
    if (errors.area) setErrors((prev) => ({ ...prev, area: '' }));
    setSelectedAreas((prev) => {
      if (prev.includes(preset)) {
        return prev.filter((item) => item !== preset);
      }
      if (prev.length >= 2) {
        setAreaNotice('Chỉ chọn tối đa 2 khu vực. Bỏ chọn 1 khu vực nếu muốn đổi.');
        return prev;
      }
      return [...prev, preset];
    });
  };

  const handleToggleActivity = (item: ActivityType) => {
    setActivityNotice('');
    setActivities((prev) => {
      if (prev.includes(item)) {
        if (prev.length === 1) {
          setActivityNotice('Chọn ít nhất 1 loại.');
          return prev;
        }
        return prev.filter((a) => a !== item);
      }
      return [...prev, item];
    });
  };

  const handleToggleFeatureCard = (key: FeatureCardKey) => {
    setFeatureNotice('');
    if (key === 'tripPlanner') {
      if (enableTripPlanner) {
        setEnableTripPlanner(false);
      } else {
        setShowTripPlannerIntro(true);
      }
      return;
    }

    setFeatures((prev) => {
      const next: RoomFeatures = { ...prev, [key]: !prev[key] };
      if (!next.time && !next.budget && !next.places) {
        setFeatureNotice('Cần bật ít nhất 1 bước bình chọn.');
        return prev;
      }
      return next;
    });
  };

  const handleResetDefaultFeatures = () => {
    setFeatures({ ...DEFAULT_ROOM_FEATURES });
    setEnableTripPlanner(false);
    setFeatureNotice('');
  };

  const handleDatesChange = (nextDates: string[]) => {
    setSelectedDates(nextDates);
    if (errors.selectedDates && nextDates.length > 0) {
      setErrors((prev) => ({ ...prev, selectedDates: '' }));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    if (!title.trim()) nextErrors.title = 'Nhập tên kèo.';
    if (selectionMode === 'preset' && selectedAreas.length === 0) {
      nextErrors.area = 'Chọn ít nhất 1 khu vực (tối đa 2), hoặc chuyển sang chế độ Cả nhóm cùng chốt.';
    }
    if ((features.time || enableTripPlanner) && selectedDates.length === 0) {
      nextErrors.selectedDates = 'Chọn ít nhất 1 ngày dự kiến trên lịch.';
    }
    if (!hostNickname.trim()) nextErrors.hostNickname = 'Nhập biệt danh của bạn.';
    else if (hostNickname.trim().length > 24) nextErrors.hostNickname = 'Tối đa 24 ký tự.';

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      const scrollTarget: {
        section: HTMLElement | null;
        focusEl?: HTMLInputElement | null;
      } | null = nextErrors.title
        ? { section: titleSectionRef.current, focusEl: titleInputRef.current }
        : nextErrors.area
          ? { section: areaSectionRef.current }
          : nextErrors.selectedDates
            ? { section: datesSectionRef.current }
            : nextErrors.hostNickname
              ? { section: nicknameSectionRef.current, focusEl: nicknameInputRef.current }
              : null;

      if (scrollTarget?.section) {
        const prefersReducedMotion =
          typeof window !== 'undefined' &&
          window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        scrollTarget.section.scrollIntoView({
          behavior: prefersReducedMotion ? 'auto' : 'smooth',
          block: 'center',
        });
        if (scrollTarget.focusEl) {
          window.setTimeout(() => {
            scrollTarget.focusEl?.focus({ preventScroll: true });
          }, prefersReducedMotion ? 0 : 280);
        }
      }
      return;
    }

    setErrors({});
    setSubmitError('');
    setIsCreating(true);

    try {
      const safeDates =
        selectedDates.length > 0 ? selectedDates : getDefaultUpcomingDateIsos(1);
      const room = await onCreateRoomSubmit({
        title: title.trim(),
        area:
          selectionMode === 'group_vote' && selectedAreas.length === 0
            ? 'Cả nhóm cùng chốt'
            : combinedAreaLabel,
        activities: selectionMode === 'group_vote' ? activities : activities,
        selectionMode,
        tags: [],
        priceTier: 'all',
        maxPriceVnd: null,
        selectedDates: safeDates,
        useTimeSlots,
        timeSlots: useTimeSlots && timeSlots.length > 0 ? timeSlots : [...TIME_PERIODS],
        features,
        enableTripPlanner,
        hostNickname: hostNickname.trim(),
      });
      setCreatedRoom(room);
    } catch (err) {
      setSubmitError(
        err instanceof Error && err.message
          ? err.message
          : 'Không thể lưu phòng lên Firebase lúc này. Vui lòng kiểm tra kết nối và thử lại.'
      );
    } finally {
      setIsCreating(false);
    }
  };

  const handleCopy = async (target: 'link' | 'code', value: string) => {
    const res = await copyToClipboard(value);
    setCopyFeedback({ target, ...res });
  };

  const handleNativeShare = async (room: RoomData) => {
    const res = await shareInviteLink({
      title: room.title,
      roomCode: room.code,
      area: room.area,
    });
    if (res.message) {
      setCopyFeedback({ target: 'share', ok: res.ok, message: res.message });
    }
  };

  if (createdRoom) {
    const inviteLink = buildInviteLink(createdRoom.code);

    return (
      <main className="max-w-xl mx-auto px-4 sm:px-6 min-h-[calc(100dvh-130px)] py-6 sm:py-10 flex items-center justify-center">
        <div className="w-full bg-white rounded-3xl border border-slate-200 shadow-xs p-5 sm:p-8 space-y-6">
          <div className="text-center space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700">
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Đã tạo phòng thành công</span>
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display leading-tight pt-1">
              {createdRoom.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600">
              {createdRoom.area} · {formatRoomActivities(createdRoom)}
              {createdRoom.enableTripPlanner ? ' · Trip Planner' : ''}
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-5">
              <div className="flex flex-col items-center text-center sm:items-start sm:text-left gap-3 flex-1 min-w-0">
                <div>
                  <p className="text-xs font-medium text-slate-500">Mã phòng mời bạn bè</p>
                  <p className="text-3xl sm:text-4xl font-mono font-extrabold tracking-widest text-slate-900 tabular-nums mt-0.5">
                    {createdRoom.code}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('code', createdRoom.code)}
                  className="w-full sm:w-auto min-h-[44px] px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-800 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-100 whitespace-nowrap"
                >
                  {copyFeedback?.target === 'code' && copyFeedback.ok ? (
                    <Check className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  <span>Sao chép mã</span>
                </button>
              </div>

              <RoomQrCode
                inviteLink={inviteLink}
                roomCode={createdRoom.code}
                roomTitle={createdRoom.title}
                size={156}
              />
            </div>

            <div className="border-t border-slate-200 pt-4 space-y-2.5">
              <input
                type="text"
                readOnly
                value={inviteLink}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Đường dẫn mời"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm font-mono text-slate-700"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy('link', inviteLink)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-800 whitespace-nowrap"
                >
                  {copyFeedback?.target === 'link' && copyFeedback.ok ? (
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  <span>Sao chép link</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleNativeShare(createdRoom)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-800 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-100 whitespace-nowrap"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Chia sẻ</span>
                </button>
              </div>
            </div>

            {copyFeedback && (
              <p
                role="status"
                className={`text-xs font-medium text-center ${
                  copyFeedback.ok ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {copyFeedback.message}
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              onClick={() => onEnterRoom(createdRoom.code)}
              className="flex-1 min-h-[48px] px-6 py-3 rounded-2xl bg-orange-600 text-white font-semibold text-base inline-flex items-center justify-center gap-2 hover:bg-orange-700 active:scale-[0.98] transition-all"
            >
              <span>Vào phòng ngay</span>
              <ArrowRight className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="min-h-[48px] px-5 py-3 rounded-2xl bg-white border border-slate-300 text-slate-700 font-semibold text-sm hover:bg-slate-50"
            >
              Trang chủ
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-7 space-y-6"
      >
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Tạo phòng mới</h1>
          <button
            type="button"
            onClick={() => {
              setTitle('Kèo cuối tuần cùng hội bạn');
              setSelectedAreas(areaPresets.slice(0, Math.min(2, areaPresets.length)));
              setAreaNotice('');
              setActivities(['Ăn uống', 'Cà phê']);
              setFeatures({ ...DEFAULT_ROOM_FEATURES });
              setSelectedDates(getDefaultUpcomingDateIsos(3));
              setUseTimeSlots(true);
              setTimeSlots([...TIME_PERIODS]);
              setEnableTripPlanner(false);
              setHostNickname(profile?.displayName || user?.displayName || 'Khánh');
              setErrors({});
              setActivityNotice('');
              setFeatureNotice('');
            }}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-orange-50 text-slate-700 hover:text-orange-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <span>Điền mẫu</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div ref={titleSectionRef} className="space-y-1.5 sm:col-span-2 scroll-mt-24">
            <label htmlFor="room-title" className="block text-sm font-semibold text-slate-900">
              Tên kèo <span className="text-rose-600">*</span>
            </label>
            <input
              ref={titleInputRef}
              id="room-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errors.title) setErrors((prev) => ({ ...prev, title: '' }));
              }}
              placeholder="Tối thứ bảy đi đâu?"
              className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl border text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500 ${
                errors.title ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300 bg-white'
              }`}
            />
            {errors.title && (
              <p className="text-xs font-medium text-rose-600" role="alert">
                {errors.title}
              </p>
            )}
            {hasDetectedIntent && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-orange-200 bg-orange-50/80 px-3 py-2 text-xs text-orange-900">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Search className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                  <span>
                    Gợi ý nhanh:{' '}
                    <strong>
                      {[
                        ...detectedTitleIntent.detectedAreaNames,
                        ...detectedTitleIntent.detectedCategoryNames,
                      ].join(' · ')}
                    </strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleApplyDetectedIntent}
                  className="px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-semibold whitespace-nowrap transition-colors"
                >
                  Áp dụng
                </button>
              </div>
            )}
          </div>

          {/* Selection Mode Toggle: Preset vs Group Vote (clean no-subtitle cards + fast-GIF '?' guide) */}
          <div className="sm:col-span-2 rounded-2xl border border-slate-200 bg-slate-50/80 p-3 space-y-2">
            <span className="block text-xs font-bold uppercase tracking-wide text-slate-600">
              Cách chốt Khu vực & Món ăn / Hoạt động
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div
                className={`relative rounded-xl border transition-all ${
                  selectionMode === 'preset'
                    ? 'border-orange-500 bg-white shadow-xs ring-1 ring-orange-500/30'
                    : 'border-slate-200 bg-white/60 hover:bg-white'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={selectionMode === 'preset'}
                  onClick={() => setSelectionMode('preset')}
                  className="w-full min-h-[50px] px-3.5 py-2.5 pr-11 text-left flex items-center gap-2 rounded-xl"
                >
                  <span className="text-sm font-bold text-slate-900">Chủ phòng chọn sẵn</span>
                  {selectionMode === 'preset' && <Check className="w-4 h-4 text-orange-600 shrink-0" />}
                </button>
                <button
                  type="button"
                  aria-label="Xem hướng dẫn Chủ phòng chọn sẵn"
                  title="Xem nhanh cách hoạt động"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectionIntroModal({ open: true, mode: 'preset' });
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-slate-400 hover:text-orange-600 hover:bg-orange-50 inline-flex items-center justify-center transition-colors"
                >
                  <HelpCircle className="w-4 h-4" />
                </button>
              </div>

              <div
                className={`relative rounded-xl border transition-all ${
                  selectionMode === 'group_vote'
                    ? 'border-orange-500 bg-white shadow-xs ring-1 ring-orange-500/30'
                    : 'border-slate-200 bg-white/60 hover:bg-white'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={selectionMode === 'group_vote'}
                  onClick={() => {
                    setSelectionMode('group_vote');
                    if (errors.area) setErrors((prev) => ({ ...prev, area: '' }));
                    try {
                      if (window.localStorage.getItem(GROUP_VOTE_INTRO_SEEN_KEY) !== '1') {
                        window.localStorage.setItem(GROUP_VOTE_INTRO_SEEN_KEY, '1');
                        setSelectionIntroModal({ open: true, mode: 'group_vote' });
                      }
                    } catch {
                      // ignore storage errors
                    }
                  }}
                  className="w-full min-h-[50px] px-3.5 py-2.5 pr-11 text-left flex items-center gap-2 rounded-xl"
                >
                  <Users className="w-4 h-4 text-orange-600 shrink-0" />
                  <span className="text-sm font-bold text-slate-900">Cả nhóm cùng chốt</span>
                  {selectionMode === 'group_vote' && <Check className="w-4 h-4 text-orange-600 shrink-0" />}
                </button>
                <button
                  type="button"
                  aria-label="Xem hướng dẫn Cả nhóm cùng chốt"
                  title="Xem nhanh cách hoạt động"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectionIntroModal({ open: true, mode: 'group_vote' });
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-slate-400 hover:text-orange-600 hover:bg-orange-50 inline-flex items-center justify-center transition-colors"
                >
                  <HelpCircle className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {selectionMode === 'preset' && (
          <div
            ref={areaSectionRef}
            className={`space-y-2.5 sm:col-span-2 scroll-mt-24 rounded-2xl transition-colors ${
              errors.area ? 'bg-rose-50/60 ring-1 ring-rose-300 p-3 -mx-3' : ''
            }`}
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="block text-sm font-semibold text-slate-900">
                Khu vực <span className="text-rose-600">*</span>
              </span>
              <span className="text-xs font-mono font-semibold text-slate-500 tabular-nums">
                Đã chọn {selectedAreas.length}/2
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {areaPresets.map((preset) => {
                const selected = selectedAreas.includes(preset);
                const maxedOut = !selected && selectedAreas.length >= 2;
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleToggleArea(preset)}
                    className={`min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-semibold border inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.97] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-1 ${
                      selected
                        ? 'bg-orange-600 text-white border-orange-600 shadow-sm shadow-orange-600/20'
                        : maxedOut
                          ? 'bg-slate-50 text-slate-400 border-slate-200 hover:border-orange-200 hover:text-slate-600'
                          : 'bg-white text-slate-800 border-slate-300 hover:bg-orange-50 hover:border-orange-300 hover:text-orange-700'
                    }`}
                  >
                    {selected && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
                    <span>{preset}</span>
                  </button>
                );
              })}
            </div>

            {areaNotice && (
              <p className="text-xs font-medium text-amber-800" role="status">
                {areaNotice}
              </p>
            )}
            {errors.area && (
              <p className="text-xs font-medium text-rose-600" role="alert">
                {errors.area}
              </p>
            )}
          </div>
          )}
        </div>

        {/* 2-Tier Multi-select Activities (Synced from Admin CMS) */}
        {selectionMode === 'preset' && (
        <div className="space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900">
              Danh mục & Món ăn chi tiết <span className="text-rose-600">*</span>
            </span>
            {features.places && (
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {matchedPlaceCount} địa điểm khớp chặt
              </span>
            )}
          </div>

          <div className="space-y-2.5">
            {categoryTree.map((group) => {
              const parentActive = activities.includes(group.parentName);
              const anyChildActive = group.children.some((c) => activities.includes(c.name));
              return (
                <div
                  key={group.parentSlug}
                  className={`rounded-2xl border p-3 transition-colors ${
                    parentActive || anyChildActive
                      ? 'border-orange-200 bg-orange-50/30'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={parentActive}
                    onClick={() => handleToggleActivity(group.parentName)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                      parentActive
                        ? 'bg-orange-600 text-white border-orange-600'
                        : 'bg-slate-100 text-slate-800 border-slate-200 hover:bg-orange-50 hover:text-orange-700'
                    }`}
                  >
                    {parentActive && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                    <span>{group.parentName}</span>
                  </button>

                  {group.children.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {group.children.map((sub) => {
                        const subActive = activities.includes(sub.name);
                        return (
                          <button
                            key={sub.slug}
                            type="button"
                            aria-pressed={subActive}
                            onClick={() => {
                              setActivityNotice('');
                              setActivities((prev) => {
                                if (prev.includes(sub.name)) {
                                  if (prev.length === 1) {
                                    setActivityNotice('Chọn ít nhất 1 loại.');
                                    return prev;
                                  }
                                  return prev.filter((a) => a !== sub.name);
                                }
                                // Selecting a specific sub-category removes the generic parent so filtering stays strict!
                                const withoutGenericParent = prev.filter(
                                  (a) => a !== group.parentName
                                );
                                return [...withoutGenericParent, sub.name];
                              });
                            }}
                            className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold border inline-flex items-center gap-1 transition-all whitespace-nowrap ${
                              subActive
                                ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-orange-300 hover:text-orange-700'
                            }`}
                          >
                            {subActive && <Check className="w-3 h-3 shrink-0" aria-hidden="true" />}
                            <span>{sub.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {activityNotice && (
            <p className="text-xs font-medium text-amber-800" role="status">
              {activityNotice}
            </p>
          )}
        </div>
        )}

        {/* Unified Features Group: 3 Core Toggle Cards + Dedicated Long-Trip Add-on Row */}
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="text-sm font-semibold text-slate-900 tabular-nums">
                Tính năng ({activeFeatureCount}/4)
              </span>
              <span className="text-xs text-slate-500 hidden sm:inline">Bấm để bật / tắt</span>
            </div>
            <button
              type="button"
              onClick={handleResetDefaultFeatures}
              aria-pressed={isDefaultFeatures}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                isDefaultFeatures
                  ? 'bg-orange-50 text-orange-700 border-orange-300'
                  : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
              }`}
            >
              {isDefaultFeatures ? (
                <Check className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>Mặc định</span>
            </button>
          </div>

          {/* 3 Core Hangout Modules — Direct-Tap Selectable Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {CORE_FEATURE_CARDS.map((item) => {
              const Icon = item.icon;
              const enabled = features[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={enabled}
                  onClick={() => handleToggleFeatureCard(item.key)}
                  className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                    enabled
                      ? 'bg-orange-50 border-orange-400 text-orange-900 shadow-2xs'
                      : 'bg-slate-100/80 border-slate-200 text-slate-400 hover:bg-white hover:text-slate-600'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        enabled ? 'text-orange-600' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {enabled && (
                    <Check
                      aria-hidden="true"
                      className="w-4 h-4 shrink-0 text-orange-600"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Dedicated Optional Add-on Bar for Trip Planner (Long / Out-of-town Trips Only) */}
          <div className="pt-2.5 border-t border-slate-200/80">
            <button
              type="button"
              role="switch"
              aria-checked={enableTripPlanner}
              onClick={() => handleToggleFeatureCard('tripPlanner')}
              className={`w-full px-3.5 py-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-all active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                enableTripPlanner
                  ? 'bg-white border-orange-400 text-slate-900 shadow-2xs'
                  : 'bg-white/70 border-dashed border-slate-300 text-slate-700 hover:bg-white hover:border-slate-400'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <MapIcon
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    enableTripPlanner ? 'text-orange-600' : 'text-slate-400'
                  }`}
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-semibold text-slate-900">Trip Planner</span>
                    <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                      Đi xa · Nhiều ngày
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Chỉ nên bật cho chuyến đi dài ngày hoặc cần lịch trình chi tiết
                  </p>
                </div>
              </div>

              <span
                aria-hidden="true"
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                  enableTripPlanner ? 'bg-orange-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                    enableTripPlanner ? 'translate-x-4.5' : 'translate-x-0.5'
                  }`}
                />
              </span>
            </button>
          </div>

          {featureNotice && (
            <p className="text-xs font-medium text-rose-600" role="alert">
              {featureNotice}
            </p>
          )}

          {/* Contextual Visual Calendar + Time Slot Picker when Time Heatmap or Trip Planner is enabled */}
          {(features.time || enableTripPlanner) && (
            <div ref={datesSectionRef} className="pt-3 border-t border-slate-200 scroll-mt-24">
              <ScheduleSetupPicker
                selectedDates={selectedDates}
                onChangeDates={handleDatesChange}
                useTimeSlots={useTimeSlots}
                onChangeUseTimeSlots={setUseTimeSlots}
                timeSlots={timeSlots}
                onChangeTimeSlots={setTimeSlots}
                error={errors.selectedDates}
              />
            </div>
          )}
        </div>

        {/* Host Nickname */}
        <div ref={nicknameSectionRef} className="space-y-1.5 scroll-mt-24">
          <label htmlFor="host-nickname" className="block text-sm font-semibold text-slate-900">
            Biệt danh của bạn <span className="text-rose-600">*</span>
          </label>
          <input
            ref={nicknameInputRef}
            id="host-nickname"
            type="text"
            value={hostNickname}
            onChange={(e) => {
              setHostNickname(e.target.value);
              if (errors.hostNickname) setErrors((prev) => ({ ...prev, hostNickname: '' }));
            }}
            placeholder="Minh, Thảo, Bảo..."
            className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl border text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500 ${
              errors.hostNickname ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300 bg-white'
            }`}
          />
          {errors.hostNickname && (
            <p className="text-xs font-medium text-rose-600" role="alert">
              {errors.hostNickname}
            </p>
          )}
        </div>

        {submitError && (
          <div
            role="alert"
            className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm font-medium text-rose-800 leading-relaxed"
          >
            {submitError}
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={isCreating}
            className="flex-1 min-h-[48px] px-6 py-3 rounded-2xl bg-orange-600 text-white font-semibold text-base inline-flex items-center justify-center gap-2 hover:bg-orange-700 disabled:opacity-60 active:scale-[0.98] transition-all"
          >
            {isCreating ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Đang đồng bộ lên Firebase...</span>
              </>
            ) : (
              <>
                <span>{submitError ? 'Thử tạo phòng lại' : 'Tạo phòng'}</span>
                <ArrowRight className="w-5 h-5" />
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[48px] px-5 py-3 rounded-2xl bg-white border border-slate-300 text-slate-700 font-semibold text-sm hover:bg-slate-50"
          >
            Hủy
          </button>
        </div>
      </form>

      {/* Short-GIF Visual Intro Pop-up when opting into Trip Planner */}
      <TripPlannerIntroModal
        open={showTripPlannerIntro}
        onEnable={() => {
          setEnableTripPlanner(true);
          setShowTripPlannerIntro(false);
        }}
        onClose={() => setShowTripPlannerIntro(false)}
      />

      {/* Short-GIF Visual Intro Pop-up for Selection Mode (Preset vs Group Vote) */}
      <SelectionModeIntroModal
        open={selectionIntroModal.open}
        initialMode={selectionIntroModal.mode}
        onSelectMode={(mode) => {
          setSelectionMode(mode);
          if (mode === 'group_vote' && errors.area) {
            setErrors((prev) => ({ ...prev, area: '' }));
          }
        }}
        onClose={() => setSelectionIntroModal((prev) => ({ ...prev, open: false }))}
      />
    </main>
  );
}
