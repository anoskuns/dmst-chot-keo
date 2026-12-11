import { DragEvent, FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CalendarPlus,
  Check,
  ExternalLink,
  GripVertical,
  Heart,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { BRAND_ASSETS } from '../../constants/brandAssets';
import { buildGoogleMapsSearchUrl, searchExtraPlacesForPlanner } from '../../data/demoData';
import { fetchPublicCatalog } from '../../services/publicCatalogService';
import {
  ActivityType,
  DaySessionId,
  DEFAULT_ACTIVITIES,
  ItineraryItem,
  MemberRecord,
  PlaceOption,
  PlannerPlaceEntry,
  RoomData,
  TripPlannerData,
} from '../../types/room';
import { formatPriceRange } from '../../utils/calculations';
import {
  buildPlannerDays,
  calculateDurationMin,
  CUSTOM_ACTIVITY_PRESETS,
  DAY_SESSIONS,
  detectDayScheduleWarnings,
  timeToMinutes,
} from '../../utils/tripPlanner';

interface ItineraryTabProps {
  room: RoomData;
  planner: TripPlannerData;
  currentMember: MemberRecord;
  canEdit: boolean;
  onUpdatePlanner: (updater: (prev: TripPlannerData) => TripPlannerData) => void;
}

const ACTIVITIES: ActivityType[] = DEFAULT_ACTIVITIES;

export function ItineraryTab({
  room,
  planner,
  canEdit,
  onUpdatePlanner,
}: ItineraryTabProps) {
  const [categoryOptions, setCategoryOptions] = useState<ActivityType[]>(() =>
    room.activities && room.activities.length > 0
      ? Array.from(new Set([...room.activities, ...ACTIVITIES]))
      : ACTIVITIES
  );

  useEffect(() => {
    let active = true;
    void fetchPublicCatalog().then((catalog) => {
      if (!active || !catalog || catalog.categories.length === 0) return;
      const liveNames = catalog.categories.map((c) => c.name);
      setCategoryOptions(liveNames);
    });
    return () => {
      active = false;
    };
  }, []);
  const days = useMemo(
    () => buildPlannerDays(planner.departureDateIso, planner.numDays),
    [planner.departureDateIso, planner.numDays]
  );

  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const safeDayIdx = Math.min(selectedDayIdx, Math.max(0, days.length - 1));
  const activeDay = days[safeDayIdx];

  const [dragOverSession, setDragOverSession] = useState<DaySessionId | null>(null);
  const [sidebarTab, setSidebarTab] = useState<'unscheduled' | 'pool'>('pool');
  const [poolFilter, setPoolFilter] = useState<'all' | 'selected' | 'scheduled'>('all');

  // Quick add place modal
  const [showAddPlaceModal, setShowAddPlaceModal] = useState(false);
  const [addPlaceTab, setAddPlaceTab] = useState<'search' | 'manual'>('search');
  const [searchQuery, setSearchQuery] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualCategory, setManualCategory] = useState<ActivityType>('Ăn uống');
  const [manualAddress, setManualAddress] = useState(planner.area);
  const [manualPriceMin, setManualPriceMin] = useState('80000');
  const [manualPriceMax, setManualPriceMax] = useState('200000');
  const [manualMapsUrl, setManualMapsUrl] = useState('');

  // Custom activity modal
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customSession, setCustomSession] = useState<DaySessionId>('sang');
  const [customTitle, setCustomTitle] = useState('');
  const [customStart, setCustomStart] = useState('08:30');
  const [customEnd, setCustomEnd] = useState('10:00');
  const [customAddress, setCustomAddress] = useState('');
  const [customNote, setCustomNote] = useState('');
  const [customAssignee, setCustomAssignee] = useState('');
  const [customMapsUrl, setCustomMapsUrl] = useState('');

  // Edit itinerary item modal
  const [editingItem, setEditingItem] = useState<ItineraryItem | null>(null);

  // Schedule modal for quick-click place assignment
  const [schedulingPlace, setSchedulingPlace] = useState<PlannerPlaceEntry | null>(null);
  const [scheduleDayIdx, setScheduleDayIdx] = useState(0);
  const [scheduleSession, setScheduleSession] = useState<DaySessionId>('sang');

  const scheduledPlaceIds = useMemo(() => {
    const set = new Set<string>();
    for (const item of planner.itinerary) {
      if (item.placeEntryId) set.add(item.placeEntryId);
    }
    return set;
  }, [planner.itinerary]);

  const unscheduledSelectedPlaces = useMemo(
    () =>
      planner.placePool.filter(
        (p) => p.selectedForTrip && !scheduledPlaceIds.has(p.id)
      ),
    [planner.placePool, scheduledPlaceIds]
  );

  const filteredPlacePool = useMemo(() => {
    const sorted = [...planner.placePool].sort((a, b) => b.likesCount - a.likesCount);
    return sorted.filter((p) => {
      const isSched = scheduledPlaceIds.has(p.id);
      if (poolFilter === 'scheduled') return isSched;
      if (poolFilter === 'selected') return p.selectedForTrip && !isSched;
      return true;
    });
  }, [planner.placePool, scheduledPlaceIds, poolFilter]);

  const activeDayItems = useMemo(
    () =>
      planner.itinerary
        .filter((it) => it.dayIndex === safeDayIdx)
        .sort((a, b) => {
          const tA = timeToMinutes(a.startTime) ?? 0;
          const tB = timeToMinutes(b.startTime) ?? 0;
          if (tA !== tB) return tA - tB;
          return a.order - b.order;
        }),
    [planner.itinerary, safeDayIdx]
  );

  const dayWarnings = useMemo(() => detectDayScheduleWarnings(activeDayItems), [activeDayItems]);

  const catalogSuggestions = useMemo(() => {
    const existingNames = planner.placePool.map((p) => p.name);
    return searchExtraPlacesForPlanner(searchQuery, planner.area, existingNames);
  }, [searchQuery, planner.area, planner.placePool]);

  const toggleSelectPlace = (placeId: string) => {
    if (!canEdit) return;
    onUpdatePlanner((prev) => ({
      ...prev,
      placePool: prev.placePool.map((p) =>
        p.id === placeId ? { ...p, selectedForTrip: !p.selectedForTrip } : p
      ),
    }));
  };

  const addPlaceToSchedule = (
    place: PlannerPlaceEntry,
    dayIndex: number,
    session: DaySessionId
  ) => {
    if (!canEdit) return;
    const sessionMeta = DAY_SESSIONS.find((s) => s.id === session) || DAY_SESSIONS[0];
    onUpdatePlanner((prev) => {
      const existingInSession = prev.itinerary.filter(
        (it) => it.dayIndex === dayIndex && it.session === session
      );
      const offsetMinutes = existingInSession.length * 90;
      const baseStartMin = (timeToMinutes(sessionMeta.defaultStart) ?? 510) + offsetMinutes;
      const clampedStart = Math.min(22 * 60, baseStartMin);
      const clampedEnd = Math.min(23 * 60 + 30, clampedStart + 90);
      const fmt = (mins: number) =>
        `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

      const startTime = fmt(clampedStart);
      const endTime = fmt(clampedEnd);

      const newItem: ItineraryItem = {
        id: `itin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        dayIndex,
        session,
        order: existingInSession.length,
        title: place.name,
        placeEntryId: place.id,
        isCustomActivity: false,
        startTime,
        endTime,
        durationMin: calculateDurationMin(startTime, endTime),
        address: place.address,
        note: `${place.category} · ${formatPriceRange(place.priceMin, place.priceMax)}`,
        assigneeName: '',
        googleMapsUrl: place.googleMapsUrl,
      };

      return {
        ...prev,
        placePool: prev.placePool.map((p) =>
          p.id === place.id ? { ...p, selectedForTrip: true } : p
        ),
        itinerary: [...prev.itinerary, newItem],
      };
    });
  };

  const handleQuickPresetActivity = (preset: (typeof CUSTOM_ACTIVITY_PRESETS)[number]) => {
    if (!canEdit) return;
    onUpdatePlanner((prev) => {
      const count = prev.itinerary.filter(
        (it) => it.dayIndex === safeDayIdx && it.session === preset.session
      ).length;
      const newItem: ItineraryItem = {
        id: `itin-pre-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        dayIndex: safeDayIdx,
        session: preset.session,
        order: count,
        title: preset.title,
        isCustomActivity: true,
        startTime: preset.startTime,
        endTime: preset.endTime,
        durationMin: calculateDurationMin(preset.startTime, preset.endTime),
        address: '',
        note: preset.note,
        assigneeName: '',
        googleMapsUrl: '',
      };
      return { ...prev, itinerary: [...prev.itinerary, newItem] };
    });
  };

  const handleAddCatalogPlace = (option: PlaceOption) => {
    if (!canEdit) return;
    const entry: PlannerPlaceEntry = {
      id: `pool-extra-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      source: 'manual',
      name: option.name,
      category: option.category,
      address: option.area,
      priceMin: option.priceMin,
      priceMax: option.priceMax,
      likesCount: 0,
      googleMapsUrl: option.googleMapsUrl || buildGoogleMapsSearchUrl(option.name, planner.area),
      imageUrl: option.imageUrl,
      selectedForTrip: true,
    };
    onUpdatePlanner((prev) => ({
      ...prev,
      placePool: [...prev.placePool, entry],
    }));
  };

  const handleAddManualPlace = (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit || !manualName.trim()) return;
    const minVal = Math.max(0, Number(manualPriceMin.replace(/\D/g, '')) || 50000);
    const maxVal = Math.max(minVal, Number(manualPriceMax.replace(/\D/g, '')) || minVal);
    const addr = manualAddress.trim() || planner.area;

    const entry: PlannerPlaceEntry = {
      id: `pool-man-${Date.now().toString(36)}`,
      source: 'manual',
      name: manualName.trim(),
      category: manualCategory,
      address: addr,
      priceMin: minVal,
      priceMax: maxVal,
      likesCount: 0,
      googleMapsUrl: manualMapsUrl.trim() || buildGoogleMapsSearchUrl(manualName.trim(), addr),
      imageUrl: '',
      selectedForTrip: true,
    };

    onUpdatePlanner((prev) => ({
      ...prev,
      placePool: [...prev.placePool, entry],
    }));
    setManualName('');
    setManualMapsUrl('');
    setShowAddPlaceModal(false);
  };

  const handleAddCustomActivity = (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit || !customTitle.trim()) return;
    onUpdatePlanner((prev) => {
      const count = prev.itinerary.filter(
        (it) => it.dayIndex === safeDayIdx && it.session === customSession
      ).length;
      const newItem: ItineraryItem = {
        id: `itin-cus-${Date.now().toString(36)}`,
        dayIndex: safeDayIdx,
        session: customSession,
        order: count,
        title: customTitle.trim(),
        isCustomActivity: true,
        startTime: customStart,
        endTime: customEnd,
        durationMin: calculateDurationMin(customStart, customEnd),
        address: customAddress.trim(),
        note: customNote.trim(),
        assigneeName: customAssignee,
        googleMapsUrl:
          customMapsUrl.trim() ||
          (customAddress.trim()
            ? buildGoogleMapsSearchUrl(customTitle.trim(), customAddress.trim())
            : ''),
      };
      return {
        ...prev,
        itinerary: [...prev.itinerary, newItem],
      };
    });
    setCustomTitle('');
    setCustomAddress('');
    setCustomNote('');
    setCustomMapsUrl('');
    setShowCustomModal(false);
  };

  const handleSaveEditedItem = (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit || !editingItem || !editingItem.title.trim()) return;
    const updated: ItineraryItem = {
      ...editingItem,
      title: editingItem.title.trim(),
      durationMin: calculateDurationMin(editingItem.startTime, editingItem.endTime),
    };
    onUpdatePlanner((prev) => ({
      ...prev,
      itinerary: prev.itinerary.map((it) => (it.id === updated.id ? updated : it)),
    }));
    setEditingItem(null);
  };

  const handleDeleteItineraryItem = (itemId: string) => {
    if (!canEdit) return;
    onUpdatePlanner((prev) => ({
      ...prev,
      itinerary: prev.itinerary.filter((it) => it.id !== itemId),
    }));
  };

  const handleMoveItemOrder = (session: DaySessionId, itemId: string, dir: -1 | 1) => {
    if (!canEdit) return;
    const sessionItems = activeDayItems.filter((it) => it.session === session);
    const idx = sessionItems.findIndex((it) => it.id === itemId);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sessionItems.length) return;

    const itemA = sessionItems[idx];
    const itemB = sessionItems[swapIdx];

    onUpdatePlanner((prev) => ({
      ...prev,
      itinerary: prev.itinerary.map((it) => {
        if (it.id === itemA.id) {
          return {
            ...it,
            startTime: itemB.startTime,
            endTime: itemB.endTime,
            durationMin: calculateDurationMin(itemB.startTime, itemB.endTime),
            order: swapIdx,
          };
        }
        if (it.id === itemB.id) {
          return {
            ...it,
            startTime: itemA.startTime,
            endTime: itemA.endTime,
            durationMin: calculateDurationMin(itemA.startTime, itemA.endTime),
            order: idx,
          };
        }
        return it;
      }),
    }));
  };

  const handleDragStartPlace = (e: DragEvent, placeId: string) => {
    e.dataTransfer.setData('application/x-chotkeo-place', placeId);
    e.dataTransfer.effectAllowed = 'copyMove';
  };

  const handleDragStartActivity = (e: DragEvent, itemId: string) => {
    e.dataTransfer.setData('application/x-chotkeo-item', itemId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDropOnSession = (e: DragEvent, session: DaySessionId) => {
    e.preventDefault();
    setDragOverSession(null);
    if (!canEdit) return;

    const placeId = e.dataTransfer.getData('application/x-chotkeo-place');
    if (placeId) {
      const place = planner.placePool.find((p) => p.id === placeId);
      if (place) addPlaceToSchedule(place, safeDayIdx, session);
      return;
    }

    const itemId = e.dataTransfer.getData('application/x-chotkeo-item');
    if (itemId) {
      const sessionMeta = DAY_SESSIONS.find((s) => s.id === session) || DAY_SESSIONS[0];
      onUpdatePlanner((prev) => ({
        ...prev,
        itinerary: prev.itinerary.map((it) =>
          it.id === itemId
            ? {
                ...it,
                dayIndex: safeDayIdx,
                session,
                startTime: it.session === session ? it.startTime : sessionMeta.defaultStart,
                endTime: it.session === session ? it.endTime : sessionMeta.defaultEnd,
                durationMin:
                  it.session === session
                    ? it.durationMin
                    : calculateDurationMin(sessionMeta.defaultStart, sessionMeta.defaultEnd),
              }
            : it
        ),
      }));
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT MAIN: Single-Sheet Day Schedule */}
      <div className="lg:col-span-8 space-y-4">
        {/* Clean Day Selector & Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
            role="tablist"
            aria-label="Chọn ngày trong lịch trình"
          >
            {days.map((day, idx) => {
              const count = planner.itinerary.filter((it) => it.dayIndex === idx).length;
              const active = idx === safeDayIdx;
              return (
                <button
                  key={day.dateIso}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedDayIdx(idx)}
                  className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>Ngày {day.dayNumber}</span>
                  <span className="font-mono text-[11px] opacity-75 tabular-nums">
                    {day.shortDate}
                  </span>
                  {count > 0 && (
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        active ? 'text-orange-300' : 'text-orange-600'
                      }`}
                    >
                      · {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setCustomSession('sang');
                setCustomStart('08:30');
                setCustomEnd('10:00');
                setShowCustomModal(true);
              }}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm hoạt động</span>
            </button>
          )}
        </div>

        {/* Conflict & Travel Buffer Warnings */}
        {dayWarnings.length > 0 && (
          <div className="space-y-2">
            {dayWarnings.map((warn) => (
              <div
                key={warn.id}
                role="alert"
                className={`rounded-xl border px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm ${
                  warn.severity === 'error'
                    ? 'bg-rose-50 border-rose-200 text-rose-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    warn.severity === 'error' ? 'text-rose-600' : 'text-amber-600'
                  }`}
                />
                <span>{warn.message}</span>
              </div>
            ))}
          </div>
        )}

        {/* Unified Day Timeline Sheet (4 Sessions separated by clean dividers) */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          {activeDay && (
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/60">
              <p className="text-sm font-bold text-slate-900">
                Ngày {activeDay.dayNumber} · {activeDay.fullLabel}
              </p>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {activeDayItems.length} hoạt động
              </span>
            </div>
          )}

          {/* Calm Quick-Start Helper when day is empty */}
          {activeDayItems.length === 0 && canEdit && (
            <div className="px-5 py-4 border-b border-slate-100 bg-emerald-50/35 flex flex-col sm:flex-row sm:items-center gap-4">
              <img
                src={BRAND_ASSETS.scheduleNotepad}
                alt="Lịch trình"
                referrerPolicy="no-referrer"
                className="w-12 h-12 object-contain shrink-0 hidden sm:block"
              />
              <div className="space-y-2 flex-1 min-w-0">
                <p className="text-xs font-semibold text-slate-700">
                  Bắt đầu nhanh cho Ngày {activeDay?.dayNumber} bằng cách chọn địa điểm bên phải
                  hoặc thêm mốc mẫu:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {CUSTOM_ACTIVITY_PRESETS.slice(0, 3).map((preset) => (
                    <button
                      key={preset.title}
                      type="button"
                      onClick={() => handleQuickPresetActivity(preset)}
                      className="min-h-[34px] px-3 py-1 rounded-lg bg-white border border-slate-200 hover:border-orange-400 hover:text-orange-700 text-xs font-medium text-slate-700 inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3 text-orange-600" />
                      <span>{preset.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="divide-y divide-slate-100">
            {DAY_SESSIONS.map((session) => {
              const sessionItems = activeDayItems.filter((it) => it.session === session.id);
              const isOver = dragOverSession === session.id;

              return (
                <section
                  key={session.id}
                  onDragOver={(e) => {
                    if (!canEdit) return;
                    e.preventDefault();
                    if (dragOverSession !== session.id) setDragOverSession(session.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverSession === session.id) setDragOverSession(null);
                  }}
                  onDrop={(e) => handleDropOnSession(e, session.id)}
                  className={`px-5 py-4 transition-colors ${
                    isOver ? 'bg-orange-50/50' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-baseline gap-2">
                      <h3 className="text-sm font-bold text-slate-900">{session.label}</h3>
                      <span className="text-xs font-mono text-slate-400 tabular-nums">
                        {session.range}
                      </span>
                    </div>

                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          setCustomSession(session.id);
                          setCustomStart(session.defaultStart);
                          setCustomEnd(session.defaultEnd);
                          setShowCustomModal(true);
                        }}
                        className="min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-500 hover:text-orange-700 hover:bg-orange-50 inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Thêm</span>
                      </button>
                    )}
                  </div>

                  {sessionItems.length === 0 ? (
                    <p
                      className={`text-xs py-2 ${
                        isOver ? 'text-orange-700 font-semibold' : 'text-slate-400'
                      }`}
                    >
                      {isOver
                        ? 'Thả vào đây để xếp vào buổi này'
                        : canEdit
                          ? 'Trống · Kéo địa điểm thả vào đây hoặc nhấn “Thêm”.'
                          : 'Chưa có hoạt động.'}
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {sessionItems.map((item, idx) => {
                        const hasConflict = dayWarnings.some(
                          (w) => w.severity === 'error' && w.itemIds.includes(item.id)
                        );
                        return (
                          <div
                            key={item.id}
                            draggable={canEdit}
                            onDragStart={(e) => handleDragStartActivity(e, item.id)}
                            className={`py-3 first:pt-1 last:pb-1 flex items-start gap-3 ${
                              hasConflict ? 'bg-rose-50/50 -mx-2 px-2 rounded-xl' : ''
                            }`}
                          >
                            {canEdit && (
                              <div
                                className="pt-1 text-slate-300 hover:text-slate-500 cursor-grab active:cursor-grabbing shrink-0"
                                title="Kéo sang buổi khác"
                              >
                                <GripVertical className="w-4 h-4" />
                              </div>
                            )}

                            <div className="w-24 shrink-0 pt-0.5">
                              <p className="text-xs font-mono font-bold text-slate-900 tabular-nums">
                                {item.startTime} – {item.endTime}
                              </p>
                              <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                                {item.durationMin} phút
                              </p>
                            </div>

                            <div className="flex-1 min-w-0 space-y-0.5">
                              <h4 className="text-sm font-bold text-slate-900">{item.title}</h4>

                              {item.address && (
                                <p className="text-xs text-slate-600 flex items-center gap-1">
                                  <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span className="truncate">{item.address}</span>
                                </p>
                              )}

                              {item.note && (
                                <p className="text-xs text-slate-500 leading-relaxed">{item.note}</p>
                              )}

                              {(item.assigneeName || item.googleMapsUrl) && (
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs pt-0.5">
                                  {item.assigneeName && (
                                    <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                                      <User className="w-3 h-3 text-slate-400" />
                                      {item.assigneeName}
                                    </span>
                                  )}
                                  {item.googleMapsUrl && (
                                    <a
                                      href={item.googleMapsUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 font-semibold text-orange-600 hover:text-orange-700"
                                    >
                                      <span>Google Maps</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                              )}
                            </div>

                            {canEdit && (
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleMoveItemOrder(session.id, item.id, -1)}
                                  aria-label="Đưa lên trước"
                                  className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-30 inline-flex items-center justify-center"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === sessionItems.length - 1}
                                  onClick={() => handleMoveItemOrder(session.id, item.id, 1)}
                                  aria-label="Đưa xuống sau"
                                  className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-30 inline-flex items-center justify-center"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingItem({ ...item })}
                                  aria-label="Chỉnh sửa"
                                  className="w-8 h-8 rounded-lg text-slate-500 hover:text-orange-700 hover:bg-orange-50 inline-flex items-center justify-center"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteItineraryItem(item.id)}
                                  aria-label="Xóa khỏi lịch"
                                  className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      </div>

      {/* RIGHT SIDEBAR: Unified Single-Container Place Picker */}
      <aside className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-100 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">Địa điểm chuyến đi</h3>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setAddPlaceTab('search');
                  setManualAddress(planner.area);
                  setShowAddPlaceModal(true);
                }}
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-orange-50 text-slate-700 hover:text-orange-700 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm quán</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setSidebarTab('pool')}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                sidebarTab === 'pool'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Kho bình chọn ({planner.placePool.length})
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('unscheduled')}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                sidebarTab === 'unscheduled'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Chờ xếp lịch ({unscheduledSelectedPlaces.length})
            </button>
          </div>

          {sidebarTab === 'pool' && (
            <div className="flex items-center gap-3 text-xs">
              {(
                [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'selected', label: 'Đã chọn' },
                  { id: 'scheduled', label: 'Đã xếp lịch' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPoolFilter(f.id)}
                  className={`font-semibold transition-colors whitespace-nowrap ${
                    poolFilter === f.id
                      ? 'text-orange-600 underline underline-offset-4'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="p-4">
          {sidebarTab === 'unscheduled' ? (
            unscheduledSelectedPlaces.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center leading-relaxed">
                Không còn địa điểm chờ xếp lịch. Chọn thêm từ tab “Kho bình chọn”.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                {unscheduledSelectedPlaces.map((place) => (
                  <div
                    key={place.id}
                    draggable={canEdit}
                    onDragStart={(e) => handleDragStartPlace(e, place.id)}
                    className="py-3 first:pt-0 last:pb-0 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{place.name}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {place.category} · {place.address}
                        </p>
                      </div>
                      {canEdit && (
                        <GripVertical className="w-4 h-4 text-slate-300 shrink-0 cursor-grab mt-0.5" />
                      )}
                    </div>

                    {canEdit && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSchedulingPlace(place);
                            setScheduleDayIdx(safeDayIdx);
                            setScheduleSession('sang');
                          }}
                          className="flex-1 min-h-[36px] px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                          <span>Xếp vào ngày</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSelectPlace(place.id)}
                          className="min-h-[36px] px-2.5 py-1 rounded-lg text-slate-500 hover:bg-slate-100 text-xs font-semibold whitespace-nowrap"
                        >
                          Bỏ chọn
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )
          ) : filteredPlacePool.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              Không có địa điểm nào thuộc mục này.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
              {filteredPlacePool.map((place) => {
                const isScheduled = scheduledPlaceIds.has(place.id);
                const statusLabel = isScheduled
                  ? 'Đã xếp lịch'
                  : place.selectedForTrip
                    ? 'Đã chọn'
                    : 'Chưa chọn';
                const statusClass = isScheduled
                  ? 'text-emerald-700'
                  : place.selectedForTrip
                    ? 'text-orange-600'
                    : 'text-slate-400';

                return (
                  <div
                    key={place.id}
                    draggable={canEdit && !isScheduled}
                    onDragStart={(e) => handleDragStartPlace(e, place.id)}
                    className="py-3 first:pt-0 last:pb-0 space-y-2"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                        {place.imageUrl ? (
                          <img
                            src={place.imageUrl}
                            alt={place.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-slate-100 text-slate-400 flex items-center justify-center">
                            <MapPin className="w-4 h-4" />
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-0.5">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-1">
                            {place.name}
                          </h4>
                          <span className="inline-flex items-center gap-0.5 text-xs font-mono font-bold text-slate-700 tabular-nums shrink-0">
                            <Heart
                              className={`w-3.5 h-3.5 ${
                                place.likesCount > 0
                                  ? 'text-orange-600 fill-orange-600'
                                  : 'text-slate-300'
                              }`}
                            />
                            {place.likesCount}
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-500 truncate">
                          {place.category} · {place.address}
                        </p>

                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className={`font-semibold ${statusClass}`}>{statusLabel}</span>
                          <span className="font-mono text-slate-600 tabular-nums">
                            {formatPriceRange(place.priceMin, place.priceMax)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {canEdit && (
                      <div className="flex items-center gap-2">
                        {!isScheduled && (
                          <button
                            type="button"
                            onClick={() => toggleSelectPlace(place.id)}
                            className={`flex-1 min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                              place.selectedForTrip
                                ? 'bg-orange-50 border-orange-200 text-orange-800 hover:bg-orange-100'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {place.selectedForTrip ? 'Bỏ chọn' : 'Chọn'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSchedulingPlace(place);
                            setScheduleDayIdx(safeDayIdx);
                            setScheduleSession('sang');
                          }}
                          className="flex-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap transition-colors"
                        >
                          {isScheduled ? 'Xếp thêm giờ' : 'Xếp vào lịch'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* MODAL 1: Schedule Place into Day & Session */}
      {schedulingPlace && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSchedulingPlace(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-orange-600">Xếp vào lịch trình</p>
                <h3 className="text-lg font-extrabold text-slate-900 mt-0.5">
                  {schedulingPlace.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSchedulingPlace(null)}
                aria-label="Đóng"
                className="w-9 h-9 rounded-xl text-slate-400 hover:bg-slate-100 inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Chọn ngày</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {days.map((d, idx) => (
                    <button
                      key={d.dateIso}
                      type="button"
                      onClick={() => setScheduleDayIdx(idx)}
                      className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                        scheduleDayIdx === idx
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      Ngày {d.dayNumber} ({d.shortDate})
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Chọn buổi</label>
                <div className="grid grid-cols-2 gap-2">
                  {DAY_SESSIONS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setScheduleSession(s.id)}
                      className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                        scheduleSession === s.id
                          ? 'bg-orange-600 text-white border-orange-600'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSchedulingPlace(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  addPlaceToSchedule(schedulingPlace, scheduleDayIdx, scheduleSession);
                  setSelectedDayIdx(scheduleDayIdx);
                  setSchedulingPlace(null);
                }}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Thêm vào lịch</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Add New Place (Search Catalog OR Manual) */}
      {showAddPlaceModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowAddPlaceModal(false)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">Thêm địa điểm mới</h3>
                <p className="text-xs text-slate-500">
                  Không làm thay đổi kết quả bình chọn gốc.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddPlaceModal(false)}
                aria-label="Đóng"
                className="w-9 h-9 rounded-xl text-slate-400 hover:bg-slate-100 inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setAddPlaceTab('search')}
                className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  addPlaceTab === 'search' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Tìm gợi ý nhanh
              </button>
              <button
                type="button"
                onClick={() => setAddPlaceTab('manual')}
                className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  addPlaceTab === 'manual' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Nhập thủ công
              </button>
            </div>

            {addPlaceTab === 'search' ? (
              <div className="space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm quán ăn, cà phê, địa điểm vui chơi..."
                    className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                  {catalogSuggestions.length === 0 ? (
                    <p className="text-xs text-slate-500 py-6 text-center">
                      Không tìm thấy địa điểm khớp. Chuyển sang tab “Nhập thủ công”.
                    </p>
                  ) : (
                    catalogSuggestions.map((opt) => (
                      <div key={opt.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">{opt.name}</p>
                          <p className="text-xs text-slate-500 truncate">
                            {opt.category} · {opt.area} · {formatPriceRange(opt.priceMin, opt.priceMax)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAddCatalogPlace(opt)}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                        >
                          + Thêm
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleAddManualPlace} className="space-y-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Tên địa điểm <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    placeholder="VD: Đồi chè Cầu Đất, Bún bò Huế..."
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">Loại hình</label>
                    <select
                      value={manualCategory}
                      onChange={(e) => setManualCategory(e.target.value as ActivityType)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                    >
                      {categoryOptions.map((act) => (
                        <option key={act} value={act}>
                          {act}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">Địa chỉ</label>
                    <input
                      type="text"
                      value={manualAddress}
                      onChange={(e) => setManualAddress(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      Giá tối thiểu (₫)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={manualPriceMin}
                      onChange={(e) => setManualPriceMin(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      Giá tối đa (₫)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={manualPriceMax}
                      onChange={(e) => setManualPriceMax(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Link Google Maps (tùy chọn)
                  </label>
                  <input
                    type="url"
                    value={manualMapsUrl}
                    onChange={(e) => setManualMapsUrl(e.target.value)}
                    placeholder="https://maps.google.com/..."
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowAddPlaceModal(false)}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold"
                  >
                    Thêm vào danh sách
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL 3: Add Custom Activity */}
      {showCustomModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowCustomModal(false)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-extrabold text-slate-900">Thêm hoạt động</h3>
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                aria-label="Đóng"
                className="w-9 h-9 rounded-xl text-slate-400 hover:bg-slate-100 inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {CUSTOM_ACTIVITY_PRESETS.map((preset) => (
                <button
                  key={preset.title}
                  type="button"
                  onClick={() => {
                    setCustomTitle(preset.title);
                    setCustomSession(preset.session);
                    setCustomStart(preset.startTime);
                    setCustomEnd(preset.endTime);
                    setCustomNote(preset.note);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-orange-50 hover:text-orange-700 text-xs font-medium text-slate-700 transition-colors"
                >
                  {preset.title}
                </button>
              ))}
            </div>

            <form onSubmit={handleAddCustomActivity} className="space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Tên hoạt động <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="VD: Di chuyển tới Đà Lạt, Nhận phòng..."
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Buổi</label>
                  <select
                    value={customSession}
                    onChange={(e) => setCustomSession(e.target.value as DaySessionId)}
                    className="w-full min-h-[42px] px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    {DAY_SESSIONS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Bắt đầu</label>
                  <input
                    type="time"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="w-full min-h-[42px] px-2.5 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Kết thúc</label>
                  <input
                    type="time"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="w-full min-h-[42px] px-2.5 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Địa chỉ (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={customAddress}
                    onChange={(e) => setCustomAddress(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Phụ trách</label>
                  <select
                    value={customAssignee}
                    onChange={(e) => setCustomAssignee(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    <option value="">Cả nhóm</option>
                    {room.members.map((m) => (
                      <option key={m.id} value={m.nickname}>
                        {m.nickname}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Ghi chú</label>
                <input
                  type="text"
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCustomModal(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold"
                >
                  Thêm vào lịch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: Edit Itinerary Item */}
      {editingItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditingItem(null)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-extrabold text-slate-900">Chỉnh sửa hoạt động</h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                aria-label="Đóng"
                className="w-9 h-9 rounded-xl text-slate-400 hover:bg-slate-100 inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditedItem} className="space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Tên hoạt động</label>
                <input
                  type="text"
                  required
                  value={editingItem.title}
                  onChange={(e) => setEditingItem({ ...editingItem, title: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Ngày</label>
                  <select
                    value={editingItem.dayIndex}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, dayIndex: Number(e.target.value) })
                    }
                    className="w-full min-h-[42px] px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    {days.map((d, idx) => (
                      <option key={d.dateIso} value={idx}>
                        Ngày {d.dayNumber}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Buổi</label>
                  <select
                    value={editingItem.session}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, session: e.target.value as DaySessionId })
                    }
                    className="w-full min-h-[42px] px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    {DAY_SESSIONS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Bắt đầu</label>
                  <input
                    type="time"
                    value={editingItem.startTime}
                    onChange={(e) => setEditingItem({ ...editingItem, startTime: e.target.value })}
                    className="w-full min-h-[42px] px-2 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Kết thúc</label>
                  <input
                    type="time"
                    value={editingItem.endTime}
                    onChange={(e) => setEditingItem({ ...editingItem, endTime: e.target.value })}
                    className="w-full min-h-[42px] px-2 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Địa chỉ</label>
                  <input
                    type="text"
                    value={editingItem.address}
                    onChange={(e) => setEditingItem({ ...editingItem, address: e.target.value })}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Phụ trách</label>
                  <select
                    value={editingItem.assigneeName}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, assigneeName: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    <option value="">Cả nhóm</option>
                    {room.members.map((m) => (
                      <option key={m.id} value={m.nickname}>
                        {m.nickname}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Ghi chú</label>
                <input
                  type="text"
                  value={editingItem.note}
                  onChange={(e) => setEditingItem({ ...editingItem, note: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold"
                >
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
