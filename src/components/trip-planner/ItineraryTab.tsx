import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  ExternalLink,
  Heart,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  User,
  X,
} from 'lucide-react';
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

function formatMinutes(totalMin: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMin));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(
    2,
    '0'
  )}`;
}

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
      setCategoryOptions(catalog.categories.map((c) => c.name));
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

  // Unified Add Stop Sheet (1 clean sheet replaces sidebar + 4 separate modals)
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [addSheetTab, setAddSheetTab] = useState<'places' | 'activity'>('places');
  const [targetSession, setTargetSession] = useState<DaySessionId>('sang');
  const [placeSearch, setPlaceSearch] = useState('');

  // Quick custom activity fields
  const [customTitle, setCustomTitle] = useState('');
  const [customStart, setCustomStart] = useState('08:30');
  const [customEnd, setCustomEnd] = useState('10:00');
  const [customAddress, setCustomAddress] = useState('');
  const [customNote, setCustomNote] = useState('');
  const [customAssignee, setCustomAssignee] = useState('');
  const [customCategory, setCustomCategory] = useState<ActivityType>('Ăn uống');

  // Edit existing item modal
  const [editingItem, setEditingItem] = useState<ItineraryItem | null>(null);

  const scheduledPlaceIds = useMemo(() => {
    const set = new Set<string>();
    for (const item of planner.itinerary) {
      if (item.placeEntryId) set.add(item.placeEntryId);
    }
    return set;
  }, [planner.itinerary]);

  const sortedPlacePool = useMemo(() => {
    const q = placeSearch.trim().toLowerCase();
    return [...planner.placePool]
      .sort((a, b) => {
        const aSched = scheduledPlaceIds.has(a.id) ? 1 : 0;
        const bSched = scheduledPlaceIds.has(b.id) ? 1 : 0;
        if (aSched !== bSched) return aSched - bSched;
        if (b.likesCount !== a.likesCount) return b.likesCount - a.likesCount;
        return Number(b.selectedForTrip) - Number(a.selectedForTrip);
      })
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.address.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
        );
      });
  }, [planner.placePool, scheduledPlaceIds, placeSearch]);

  const extraCatalogSuggestions = useMemo(() => {
    if (!placeSearch.trim()) return [];
    const existingNames = planner.placePool.map((p) => p.name);
    return searchExtraPlacesForPlanner(placeSearch, planner.area, existingNames).slice(0, 5);
  }, [placeSearch, planner.area, planner.placePool]);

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

  const openAddSheet = (session: DaySessionId, tab: 'places' | 'activity' = 'places') => {
    const sessionMeta = DAY_SESSIONS.find((s) => s.id === session) || DAY_SESSIONS[0];
    const existingCount = planner.itinerary.filter(
      (it) => it.dayIndex === safeDayIdx && it.session === session
    ).length;
    const baseMin = (timeToMinutes(sessionMeta.defaultStart) ?? 510) + existingCount * 90;
    const start = formatMinutes(Math.min(22 * 60, baseMin));
    const end = formatMinutes(Math.min(23 * 60 + 30, Math.min(22 * 60, baseMin) + 90));

    setTargetSession(session);
    setAddSheetTab(tab);
    setPlaceSearch('');
    setCustomTitle('');
    setCustomStart(start);
    setCustomEnd(end);
    setCustomAddress('');
    setCustomNote('');
    setCustomAssignee('');
    setAddSheetOpen(true);
  };

  const addPlaceToSession = (place: PlannerPlaceEntry, session: DaySessionId) => {
    if (!canEdit) return;
    const sessionMeta = DAY_SESSIONS.find((s) => s.id === session) || DAY_SESSIONS[0];
    onUpdatePlanner((prev) => {
      const existingInSession = prev.itinerary.filter(
        (it) => it.dayIndex === safeDayIdx && it.session === session
      );
      const baseStartMin =
        (timeToMinutes(sessionMeta.defaultStart) ?? 510) + existingInSession.length * 90;
      const clampedStart = Math.min(22 * 60, baseStartMin);
      const clampedEnd = Math.min(23 * 60 + 30, clampedStart + 90);
      const startTime = formatMinutes(clampedStart);
      const endTime = formatMinutes(clampedEnd);

      const newItem: ItineraryItem = {
        id: `itin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        dayIndex: safeDayIdx,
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

      const poolHasPlace = prev.placePool.some((p) => p.id === place.id);
      return {
        ...prev,
        placePool: poolHasPlace
          ? prev.placePool.map((p) =>
              p.id === place.id ? { ...p, selectedForTrip: true } : p
            )
          : [...prev.placePool, { ...place, selectedForTrip: true }],
        itinerary: [...prev.itinerary, newItem],
      };
    });
    setAddSheetOpen(false);
  };

  const handleAddExtraCatalogPlace = (option: PlaceOption) => {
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
    addPlaceToSession(entry, targetSession);
  };

  const handleQuickPreset = (preset: (typeof CUSTOM_ACTIVITY_PRESETS)[number]) => {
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
    setAddSheetOpen(false);
  };

  const handleAddCustomActivity = (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit || !customTitle.trim()) return;
    const addr = customAddress.trim();
    const noteText = customNote.trim() || customCategory;
    onUpdatePlanner((prev) => {
      const count = prev.itinerary.filter(
        (it) => it.dayIndex === safeDayIdx && it.session === targetSession
      ).length;
      const newItem: ItineraryItem = {
        id: `itin-cus-${Date.now().toString(36)}`,
        dayIndex: safeDayIdx,
        session: targetSession,
        order: count,
        title: customTitle.trim(),
        isCustomActivity: true,
        startTime: customStart,
        endTime: customEnd,
        durationMin: calculateDurationMin(customStart, customEnd),
        address: addr,
        note: noteText,
        assigneeName: customAssignee,
        googleMapsUrl: addr ? buildGoogleMapsSearchUrl(customTitle.trim(), addr) : '',
      };
      return { ...prev, itinerary: [...prev.itinerary, newItem] };
    });
    setAddSheetOpen(false);
  };

  const handleDeleteItem = (itemId: string) => {
    if (!canEdit) return;
    onUpdatePlanner((prev) => ({
      ...prev,
      itinerary: prev.itinerary.filter((it) => it.id !== itemId),
    }));
  };

  const handleShiftItem = (itemId: string, direction: -1 | 1) => {
    if (!canEdit) return;
    onUpdatePlanner((prev) => {
      const target = prev.itinerary.find((it) => it.id === itemId);
      if (!target) return prev;
      const siblings = prev.itinerary
        .filter((it) => it.dayIndex === target.dayIndex && it.session === target.session)
        .sort((a, b) => {
          const tA = timeToMinutes(a.startTime) ?? 0;
          const tB = timeToMinutes(b.startTime) ?? 0;
          return tA !== tB ? tA - tB : a.order - b.order;
        });
      const idx = siblings.findIndex((s) => s.id === itemId);
      const swapIdx = idx + direction;
      if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return prev;

      const a = siblings[idx];
      const b = siblings[swapIdx];
      return {
        ...prev,
        itinerary: prev.itinerary.map((it) => {
          if (it.id === a.id) {
            return { ...it, startTime: b.startTime, endTime: b.endTime, order: swapIdx };
          }
          if (it.id === b.id) {
            return { ...it, startTime: a.startTime, endTime: a.endTime, order: idx };
          }
          return it;
        }),
      };
    });
  };

  const handleSaveEditItem = (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit || !editingItem || !editingItem.title.trim()) return;
    onUpdatePlanner((prev) => ({
      ...prev,
      itinerary: prev.itinerary.map((it) =>
        it.id === editingItem.id
          ? {
              ...editingItem,
              title: editingItem.title.trim(),
              durationMin: calculateDurationMin(editingItem.startTime, editingItem.endTime),
            }
          : it
      ),
    }));
    setEditingItem(null);
  };

  const unscheduledLikesCount = planner.placePool.filter(
    (p) => p.likesCount > 0 && !scheduledPlaceIds.has(p.id)
  ).length;

  return (
    <div className="space-y-4">
      {/* Horizontal Day Selector */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 flex-1">
            {days.map((day, idx) => {
              const count = planner.itinerary.filter((it) => it.dayIndex === idx).length;
              const isSelected = idx === safeDayIdx;
              return (
                <button
                  key={day.dateIso}
                  type="button"
                  onClick={() => setSelectedDayIdx(idx)}
                  className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-left shrink-0 transition-all active:scale-[0.98] ${
                    isSelected
                      ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-orange-50 hover:border-orange-200'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs sm:text-sm font-bold whitespace-nowrap">
                      Ngày {day.dayNumber}
                    </span>
                    <span
                      className={`text-[11px] font-mono px-1.5 py-0.5 rounded-md tabular-nums ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-white text-slate-500 border border-slate-200'
                      }`}
                    >
                      {count}
                    </span>
                  </div>
                  <p
                    className={`text-[11px] font-mono tabular-nums mt-0.5 ${
                      isSelected ? 'text-orange-100' : 'text-slate-500'
                    }`}
                  >
                    {day.shortDate}
                  </p>
                </button>
              );
            })}
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={() => openAddSheet('sang', 'places')}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 shadow-xs active:scale-[0.98]"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Thêm điểm</span>
            </button>
          )}
        </div>

        {/* Helpful 1-line status when liked places are waiting to be placed */}
        {canEdit && unscheduledLikesCount > 0 && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-orange-50/80 border border-orange-200/80 px-3 py-2 text-xs text-orange-950">
            <span>
              Có <strong>{unscheduledLikesCount} quán nhóm thích</strong> chưa xếp vào lịch.
            </span>
            <button
              type="button"
              onClick={() => openAddSheet('sang', 'places')}
              className="font-bold text-orange-700 hover:text-orange-800 whitespace-nowrap underline underline-offset-2"
            >
              Xếp ngay
            </button>
          </div>
        )}

        {/* Schedule Overlap Warnings */}
        {dayWarnings.length > 0 && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 space-y-1">
            {dayWarnings.slice(0, 2).map((w, i) => (
              <p key={i} className="text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                <span>{w.message}</span>
              </p>
            ))}
          </div>
        )}
      </div>

      {/* Empty Day Starter Guide (Makes it obvious how to begin!) */}
      {activeDayItems.length === 0 && (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-5 sm:p-6 text-center space-y-4">
          <div className="space-y-1">
            <p className="text-sm sm:text-base font-bold text-slate-900">
              {activeDay?.fullLabel || 'Ngày này'} chưa có lịch trình
            </p>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
              {canEdit
                ? 'Chọn nhanh quán cả nhóm đã thích hoặc thêm hoạt động theo từng buổi Sáng / Trưa / Chiều / Tối.'
                : 'Chủ phòng đang lên lịch cho ngày này. Bạn có thể gửi đề xuất ở nút phía trên.'}
            </p>
          </div>

          {canEdit && (
            <>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => openAddSheet('sang', 'places')}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <Heart className="w-4 h-4" />
                  <span>Chọn từ quán đã thích</span>
                </button>
                <button
                  type="button"
                  onClick={() => openAddSheet('sang', 'activity')}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Thêm hoạt động tự do</span>
                </button>
              </div>

              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-400 mr-1">Thêm nhanh:</span>
                {CUSTOM_ACTIVITY_PRESETS.slice(0, 4).map((preset) => (
                  <button
                    key={preset.title}
                    type="button"
                    onClick={() => handleQuickPreset(preset)}
                    className="min-h-[32px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-orange-50 text-slate-700 hover:text-orange-700 text-xs font-semibold transition-colors"
                  >
                    + {preset.title}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* 4 Clean Mobile-First Session Cards (Compact when empty, airy timeline when populated) */}
      <div className="space-y-3">
        {DAY_SESSIONS.map((session) => {
          const items = activeDayItems.filter((it) => it.session === session.id);

          return (
            <div
              key={session.id}
              className="bg-white rounded-2xl border border-slate-200 overflow-hidden"
            >
              {/* Session Header */}
              <div className="px-4 py-3 flex items-center justify-between gap-2 bg-slate-50/70 border-b border-slate-100">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm font-extrabold text-slate-900">{session.label}</span>
                  <span className="text-xs font-mono text-slate-400 tabular-nums">
                    {session.range}
                  </span>
                  {items.length > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-orange-50 text-orange-700 text-[11px] font-mono font-bold tabular-nums">
                      {items.length}
                    </span>
                  )}
                </div>

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => openAddSheet(session.id, 'places')}
                    className="min-h-[34px] px-3 py-1 rounded-lg bg-white border border-slate-200 hover:border-orange-300 hover:text-orange-700 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition-colors shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm</span>
                  </button>
                )}
              </div>

              {/* Stops List */}
              {items.length > 0 && (
                <div className="divide-y divide-slate-100">
                  {items.map((item, idx) => (
                    <div
                      key={item.id}
                      className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/50 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="shrink-0 px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-800 font-mono text-xs font-bold tabular-nums text-center min-w-[68px]">
                          <div>{item.startTime}</div>
                          {item.endTime && (
                            <div className="text-[10px] font-medium text-slate-500">
                              {item.endTime}
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 space-y-0.5">
                          <h4 className="text-sm sm:text-base font-bold text-slate-900 leading-snug break-words">
                            {item.title}
                          </h4>
                          {item.address && (
                            <p className="text-xs text-slate-500 flex items-center gap-1 break-words">
                              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>{item.address}</span>
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 pt-0.5">
                            {item.note && <span>{item.note}</span>}
                            {item.assigneeName && (
                              <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                                <User className="w-3 h-3 text-slate-400" />
                                {item.assigneeName}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Touch-Friendly Row Actions */}
                      <div className="flex items-center justify-end gap-1.5 shrink-0 pl-16 sm:pl-0">
                        {item.googleMapsUrl && (
                          <a
                            href={item.googleMapsUrl}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Mở bản đồ ${item.title}`}
                            className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Maps</span>
                          </a>
                        )}

                        {canEdit && (
                          <>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleShiftItem(item.id, -1)}
                              aria-label="Đẩy lên"
                              className="w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-30 text-slate-600 inline-flex items-center justify-center"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === items.length - 1}
                              onClick={() => handleShiftItem(item.id, 1)}
                              aria-label="Đẩy xuống"
                              className="w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-30 text-slate-600 inline-flex items-center justify-center"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingItem({ ...item })}
                              aria-label="Sửa hoạt động"
                              className="w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-orange-50 hover:text-orange-700 text-slate-600 inline-flex items-center justify-center"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(item.id)}
                              aria-label="Xóa hoạt động"
                              className="w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 text-slate-600 inline-flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* UNIFIED ADD STOP BOTTOM SHEET / MODAL */}
      {addSheetOpen && canEdit && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setAddSheetOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Thêm vào lịch trình"
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[88dvh] flex flex-col bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl overflow-hidden pb-safe"
          >
            {/* Sheet Header */}
            <div className="px-5 pt-4 pb-3 border-b border-slate-100 space-y-3 shrink-0">
              <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto sm:hidden" />
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-900 font-display">
                    Thêm vào {activeDay ? `Ngày ${activeDay.dayNumber}` : 'lịch trình'}
                  </h3>
                  <p className="text-xs text-slate-500">Chọn buổi rồi chạm 1 lần để xếp vào lịch</p>
                </div>
                <button
                  type="button"
                  onClick={() => setAddSheetOpen(false)}
                  aria-label="Đóng"
                  className="w-9 h-9 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 inline-flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Session Picker Pills */}
              <div className="grid grid-cols-4 gap-1.5">
                {DAY_SESSIONS.map((s) => {
                  const active = targetSession === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setTargetSession(s.id);
                        setCustomStart(s.defaultStart);
                        const startMin = timeToMinutes(s.defaultStart) ?? 510;
                        setCustomEnd(formatMinutes(startMin + 90));
                      }}
                      className={`min-h-[36px] rounded-xl text-xs font-bold border transition-colors ${
                        active
                          ? 'bg-orange-600 text-white border-orange-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-orange-50'
                      }`}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>

              {/* 2-Tab Switch: Places vs Custom Activity */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100">
                <button
                  type="button"
                  onClick={() => setAddSheetTab('places')}
                  className={`min-h-[36px] rounded-lg text-xs font-bold transition-colors ${
                    addSheetTab === 'places'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Quán trong phòng ({planner.placePool.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAddSheetTab('activity')}
                  className={`min-h-[36px] rounded-lg text-xs font-bold transition-colors ${
                    addSheetTab === 'activity'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Hoạt động tự do
                </button>
              </div>
            </div>

            {/* Sheet Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {addSheetTab === 'places' ? (
                <>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={placeSearch}
                      onChange={(e) => setPlaceSearch(e.target.value)}
                      placeholder="Tìm tên quán trong phòng hoặc quán gợi ý..."
                      className="w-full min-h-[42px] pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>

                  {sortedPlacePool.length > 0 ? (
                    <div className="space-y-2">
                      {sortedPlacePool.map((place) => {
                        const alreadyPlaced = scheduledPlaceIds.has(place.id);
                        return (
                          <div
                            key={place.id}
                            className="p-3 rounded-2xl border border-slate-200 bg-white flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-1.5">
                                <p className="text-sm font-bold text-slate-900 truncate">
                                  {place.name}
                                </p>
                                {alreadyPlaced && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold shrink-0">
                                    Đã xếp
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500 truncate">
                                {place.category} · {formatPriceRange(place.priceMin, place.priceMax)}
                                {place.likesCount > 0 ? ` · ${place.likesCount} thích` : ''}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => addPlaceToSession(place, targetSession)}
                              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
                            >
                              {alreadyPlaced ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                              <span>{alreadyPlaced ? 'Thêm nữa' : 'Chọn'}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 text-center py-4">
                      Không tìm thấy quán phù hợp trong danh sách phòng.
                    </p>
                  )}

                  {extraCatalogSuggestions.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <p className="text-xs font-bold text-slate-500">Gợi ý thêm từ kho Chốt Kèo</p>
                      {extraCatalogSuggestions.map((opt) => (
                        <div
                          key={opt.id}
                          className="p-3 rounded-2xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">{opt.name}</p>
                            <p className="text-xs text-slate-500 truncate">
                              {opt.area} · {formatPriceRange(opt.priceMin, opt.priceMax)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAddExtraCatalogPlace(opt)}
                            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:border-orange-300 hover:text-orange-700 text-slate-800 text-xs font-bold shrink-0"
                          >
                            + Xếp lịch
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <form onSubmit={handleAddCustomActivity} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold text-slate-500">
                      Hoặc chọn mẫu nhanh (1 chạm):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {CUSTOM_ACTIVITY_PRESETS.map((preset) => (
                        <button
                          key={preset.title}
                          type="button"
                          onClick={() => handleQuickPreset(preset)}
                          className="min-h-[32px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-orange-50 text-slate-700 hover:text-orange-700 text-xs font-semibold"
                        >
                          + {preset.title}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      Tên hoạt động / địa điểm <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder="VD: Check-in homestay, Di chuyển ra biển..."
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700">Bắt đầu</label>
                      <input
                        type="time"
                        value={customStart}
                        onChange={(e) => setCustomStart(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700">Kết thúc</label>
                      <input
                        type="time"
                        value={customEnd}
                        onChange={(e) => setCustomEnd(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700">Loại</label>
                      <select
                        value={customCategory}
                        onChange={(e) => setCustomCategory(e.target.value as ActivityType)}
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                      >
                        {categoryOptions.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        Người phụ trách
                      </label>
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
                    <label className="block text-xs font-semibold text-slate-700">
                      Địa chỉ (tùy chọn)
                    </label>
                    <input
                      type="text"
                      value={customAddress}
                      onChange={(e) => setCustomAddress(e.target.value)}
                      placeholder={planner.area}
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      Ghi chú (tùy chọn)
                    </label>
                    <input
                      type="text"
                      value={customNote}
                      onChange={(e) => setCustomNote(e.target.value)}
                      placeholder="VD: Đặt bàn trước, mang áo khoác..."
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full min-h-[46px] px-5 py-2.5 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <Clock className="w-4 h-4" />
                    <span>Thêm vào lịch trình</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* EDIT ITEM MODAL */}
      {editingItem && canEdit && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setEditingItem(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Sửa điểm dừng"
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-[88dvh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-4 shadow-2xl pb-safe"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 font-display">
                Sửa hoạt động
              </h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                aria-label="Đóng"
                className="w-9 h-9 rounded-xl text-slate-400 hover:bg-slate-100 inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditItem} className="space-y-3.5">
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

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Ngày</label>
                  <select
                    value={editingItem.dayIndex}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, dayIndex: Number(e.target.value) })
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    {days.map((d, idx) => (
                      <option key={d.dateIso} value={idx}>
                        Ngày {d.dayNumber} ({d.shortDate})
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
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    {DAY_SESSIONS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Bắt đầu</label>
                  <input
                    type="time"
                    value={editingItem.startTime}
                    onChange={(e) => setEditingItem({ ...editingItem, startTime: e.target.value })}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Kết thúc</label>
                  <input
                    type="time"
                    value={editingItem.endTime}
                    onChange={(e) => setEditingItem({ ...editingItem, endTime: e.target.value })}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-slate-700">Địa chỉ</label>
                <input
                  type="text"
                  value={editingItem.address}
                  onChange={(e) => setEditingItem({ ...editingItem, address: e.target.value })}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-slate-700">Ghi chú</label>
                  <input
                    type="text"
                    value={editingItem.note}
                    onChange={(e) => setEditingItem({ ...editingItem, note: e.target.value })}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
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
