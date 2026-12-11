import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Check,
  CheckSquare,
  Copy,
  Heart,
  ListChecks,
  Loader2,
  Map as MapIcon,
  RotateCcw,
  Share2,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { AREA_PRESETS, DEFAULT_ROOM_FEATURES, getMatchedPlaceCount } from '../data/demoData';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchPublicCatalog,
  PublicCatalogData,
  selectCatalogPlacesForRoom,
} from '../services/publicCatalogService';
import {
  ActivityType,
  DEFAULT_ACTIVITIES,
  RoomData,
  RoomFeatures,
  RoomPriceTier,
  TimePeriod,
} from '../types/room';
import {
  buildInviteLink,
  copyToClipboard,
  formatRoomActivities,
  shareInviteLink,
  TIME_PERIODS,
} from '../utils/calculations';
import { ScheduleSetupPicker } from './ScheduleSetupPicker';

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

const FEATURE_CARDS: Array<{
  key: FeatureCardKey;
  label: string;
  icon: typeof CalendarDays;
}> = [
  { key: 'time', label: 'Heatmap giờ rảnh', icon: CalendarDays },
  { key: 'budget', label: 'Ngân sách riêng tư', icon: ShieldCheck },
  { key: 'places', label: 'Quẹt địa điểm', icon: Heart },
  { key: 'tripPlanner', label: 'Trip Planner', icon: MapIcon },
];

export function CreateRoomView({
  onCreateRoomSubmit,
  onEnterRoom,
  onBackHome,
}: CreateRoomViewProps) {
  const { user, profile } = useAuth();
  const [title, setTitle] = useState('');
  const [area, setArea] = useState('');
  const [activities, setActivities] = useState<ActivityType[]>(['Ăn uống']);
  const [activityNotice, setActivityNotice] = useState('');
  const [features, setFeatures] = useState<RoomFeatures>({ ...DEFAULT_ROOM_FEATURES });
  const [featureNotice, setFeatureNotice] = useState('');
  const [selectedDates, setSelectedDates] = useState<string[]>(() => getDefaultUpcomingDateIsos(3));
  const [useTimeSlots, setUseTimeSlots] = useState(true);
  const [timeSlots, setTimeSlots] = useState<TimePeriod[]>(() => [...TIME_PERIODS]);
  const [enableTripPlanner, setEnableTripPlanner] = useState(false);
  const [showTripPlannerIntro, setShowTripPlannerIntro] = useState(false);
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

  useEffect(() => {
    let active = true;
    void fetchPublicCatalog(true).then((data) => {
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

  const activityOptions = useMemo(
    () =>
      catalog && catalog.categories.length > 0
        ? catalog.categories.map((c) => c.name)
        : ACTIVITIES,
    [catalog]
  );

  const matchedPlaceCount = useMemo(() => {
    const liveCount = catalog
      ? selectCatalogPlacesForRoom(catalog.places, area, activities, 60, 'all', [], null).length
      : 0;
    return liveCount > 0 ? liveCount : getMatchedPlaceCount(activities);
  }, [catalog, area, activities]);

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
    if (!area.trim()) nextErrors.area = 'Nhập khu vực.';
    if ((features.time || enableTripPlanner) && selectedDates.length === 0) {
      nextErrors.selectedDates = 'Chọn ít nhất 1 ngày dự kiến trên lịch.';
    }
    if (!hostNickname.trim()) nextErrors.hostNickname = 'Nhập biệt danh của bạn.';
    else if (hostNickname.trim().length > 24) nextErrors.hostNickname = 'Tối đa 24 ký tự.';

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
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
        area: area.trim(),
        activities,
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
      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 space-y-6">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-emerald-700">Đã tạo phòng</p>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              {createdRoom.title}
            </h1>
            <p className="text-sm text-slate-600">
              {createdRoom.area} · {formatRoomActivities(createdRoom)}
              {createdRoom.enableTripPlanner ? ' · Trip Planner' : ''}
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500">Mã phòng</p>
                <p className="text-2xl font-mono font-bold tracking-wider text-slate-900 tabular-nums">
                  {createdRoom.code}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopy('code', createdRoom.code)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-800 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-100 whitespace-nowrap"
              >
                {copyFeedback?.target === 'code' && copyFeedback.ok ? (
                  <Check className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span>Sao chép mã</span>
              </button>
            </div>

            <div className="border-t border-slate-200 pt-4 flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                readOnly
                value={inviteLink}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Đường dẫn mời"
                className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm font-mono text-slate-700"
              />
              <button
                type="button"
                onClick={() => handleCopy('link', inviteLink)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-800 whitespace-nowrap shrink-0"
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
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-800 text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                <Share2 className="w-4 h-4" />
                <span>Chia sẻ</span>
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

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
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
              setTitle('Đà Lạt cuối tuần cùng hội bạn');
              setArea('Đà Lạt');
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
            <Sparkles className="w-3.5 h-3.5 text-orange-600" aria-hidden="true" />
            <span>Điền mẫu</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="room-title" className="block text-sm font-semibold text-slate-900">
              Tên kèo <span className="text-rose-600">*</span>
            </label>
            <input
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
          </div>

          <div className="space-y-2 sm:col-span-2">
            <label htmlFor="room-area" className="block text-sm font-semibold text-slate-900">
              Khu vực <span className="text-rose-600">*</span>
            </label>
            <input
              id="room-area"
              type="text"
              value={area}
              onChange={(e) => {
                setArea(e.target.value);
                if (errors.area) setErrors((prev) => ({ ...prev, area: '' }));
              }}
              placeholder="Chọn nhanh bên dưới hoặc nhập khu vực..."
              className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl border text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500 ${
                errors.area ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300 bg-white'
              }`}
            />
            <div className="flex flex-wrap gap-2">
              {areaPresets.map((preset) => {
                const selected = area.trim().toLowerCase() === preset.toLowerCase();
                return (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setArea(preset);
                      if (errors.area) setErrors((prev) => ({ ...prev, area: '' }));
                    }}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all whitespace-nowrap ${
                      selected
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-orange-50 hover:border-orange-200 hover:text-orange-700'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
            {errors.area && (
              <p className="text-xs font-medium text-rose-600" role="alert">
                {errors.area}
              </p>
            )}
          </div>
        </div>

        {/* Multi-select Activities (Synced from Admin CMS) */}
        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900">
              Loại hoạt động <span className="text-rose-600">*</span>
            </span>
            {features.places && (
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {matchedPlaceCount} địa điểm phù hợp
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {activityOptions.map((item) => {
              const active = activities.includes(item);
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleToggleActivity(item)}
                  className={`min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-semibold border inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                    active
                      ? 'bg-orange-600 text-white border-orange-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {active && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
                  <span>{item}</span>
                </button>
              );
            })}
          </div>
          {activityNotice && (
            <p className="text-xs font-medium text-amber-800" role="status">
              {activityNotice}
            </p>
          )}
        </div>

        {/* Unified Features Group: Heatmap + Budget + Places + Trip Planner (2×2 Grid) */}
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-slate-900 tabular-nums">
              Tính năng ({activeFeatureCount}/4)
            </span>
            <button
              type="button"
              onClick={handleResetDefaultFeatures}
              aria-pressed={isDefaultFeatures}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                isDefaultFeatures
                  ? 'bg-slate-900 text-white border-slate-900'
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {FEATURE_CARDS.map((item) => {
              const Icon = item.icon;
              const enabled =
                item.key === 'tripPlanner' ? enableTripPlanner : features[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={enabled}
                  onClick={() => handleToggleFeatureCard(item.key)}
                  className={`min-h-[52px] px-4 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                    enabled
                      ? 'bg-white border-orange-500 text-slate-900'
                      : 'bg-slate-100/80 border-slate-200 text-slate-500 hover:bg-white'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5 text-sm font-semibold min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        enabled ? 'text-orange-600' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      enabled ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  >
                    {enabled ? 'Bật' : 'Tắt'}
                  </span>
                </button>
              );
            })}
          </div>

          {featureNotice && (
            <p className="text-xs font-medium text-rose-600" role="alert">
              {featureNotice}
            </p>
          )}

          {/* Contextual Visual Calendar + Time Slot Picker when Time Heatmap or Trip Planner is enabled */}
          {(features.time || enableTripPlanner) && (
            <div className="pt-3 border-t border-slate-200">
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
        <div className="space-y-1.5">
          <label htmlFor="host-nickname" className="block text-sm font-semibold text-slate-900">
            Biệt danh của bạn <span className="text-rose-600">*</span>
          </label>
          <input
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

      {/* Trip Planner Intro Pop-up (Shown when host opts to enable Trip Planner) */}
      {showTripPlannerIntro && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowTripPlannerIntro(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="trip-planner-intro-title"
            className="w-full max-w-md bg-white rounded-3xl border border-slate-200 p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
                  <MapIcon className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2
                    id="trip-planner-intro-title"
                    className="text-lg font-extrabold text-slate-900 font-display"
                  >
                    Trip Planner là gì?
                  </h2>
                  <p className="text-xs text-slate-500">
                    Không gian lập kế hoạch sau khi cả nhóm chốt kèo
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTripPlannerIntro(false)}
                aria-label="Đóng"
                className="w-8 h-8 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 inline-flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-sm text-slate-700">
              <div className="flex items-start gap-3 rounded-2xl bg-slate-50 border border-slate-100 p-3">
                <CalendarDays className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm leading-snug">
                  <strong className="text-slate-900">Lịch trình theo ngày:</strong> sắp xếp các
                  quán đã bình chọn theo buổi Sáng / Trưa / Chiều / Tối.
                </p>
              </div>
              <div className="flex items-start gap-3 rounded-2xl bg-slate-50 border border-slate-100 p-3">
                <Wallet className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm leading-snug">
                  <strong className="text-slate-900">Quỹ nhóm & tự chia tiền:</strong> gom quỹ
                  chung từ ngân sách nhóm, ghi chi tiêu và tự tính ai chuyển cho ai.
                </p>
              </div>
              <div className="flex items-start gap-3 rounded-2xl bg-slate-50 border border-slate-100 p-3">
                <CheckSquare className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm leading-snug">
                  <strong className="text-slate-900">Checklist đồ đạc:</strong> danh sách đồ cá
                  nhân & đồ chung để không ai quên mang theo.
                </p>
              </div>
              <div className="flex items-start gap-3 rounded-2xl bg-slate-50 border border-slate-100 p-3">
                <ListChecks className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm leading-snug">
                  <strong className="text-slate-900">Phân công việc & xuất PDF:</strong> giao việc
                  đặt bàn, đặt xe và xuất bản tóm tắt lịch trình gửi nhóm.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowTripPlannerIntro(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition-colors"
              >
                Để sau
              </button>
              <button
                type="button"
                onClick={() => {
                  setEnableTripPlanner(true);
                  setShowTripPlannerIntro(false);
                }}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Check className="w-4 h-4" />
                <span>Bật Trip Planner</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
