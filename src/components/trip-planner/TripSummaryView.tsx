import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  FileDown,
  MapPin,
  Pencil,
} from 'lucide-react';
import { BRAND_ASSETS } from '../../constants/brandAssets';
import { PlannerTabId, RoomData, TripPlannerData } from '../../types/room';
import { formatVnd } from '../../utils/calculations';
import {
  buildPlannerDays,
  DAY_SESSIONS,
  formatTripDurationLabel,
  PACKING_CATEGORIES,
  timeToMinutes,
} from '../../utils/tripPlanner';

interface TripSummaryViewProps {
  room: RoomData;
  planner: TripPlannerData;
  isHost: boolean;
  onBackToEditor: (tab?: PlannerTabId) => void;
  onCopySummary: () => void;
  onExportPdf: () => void;
  onUpdatePlanner: (updater: (prev: TripPlannerData) => TripPlannerData) => void;
}

export function TripSummaryView({
  room,
  planner,
  isHost,
  onBackToEditor,
  onCopySummary,
  onExportPdf,
  onUpdatePlanner,
}: TripSummaryViewProps) {
  const days = useMemo(
    () => buildPlannerDays(planner.departureDateIso, planner.numDays),
    [planner.departureDateIso, planner.numDays]
  );

  const [dayFilter, setDayFilter] = useState<'all' | number>('all');
  const [mobileSection, setMobileSection] = useState<'schedule' | 'packing' | 'more'>('schedule');

  const memberCount = Math.max(1, room.members.length);
  const totalEst = planner.expenses.reduce((s, e) => s + (e.estimatedVnd || 0), 0);
  const totalAct = planner.expenses.reduce((s, e) => s + (e.actualVnd || 0), 0);
  const perPersonEst = Math.round(totalEst / memberCount);

  const packedTotal = planner.packingList.length;
  const packedDone = planner.packingList.filter((p) => p.checked).length;
  const packedPct = packedTotal > 0 ? Math.round((packedDone / packedTotal) * 100) : 0;

  const openTasks = planner.tasks.filter((t) => !t.completed);

  const handleTogglePackingItem = (itemId: string) => {
    onUpdatePlanner((prev) => ({
      ...prev,
      packingList: prev.packingList.map((item) =>
        item.id === itemId ? { ...item, checked: !item.checked } : item
      ),
    }));
  };

  const visibleDays = dayFilter === 'all' ? days : days.filter((_, idx) => idx === dayFilter);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Single Clean Overview Surface (Zero duplication with workspace header) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src={planner.isFinalized ? BRAND_ASSETS.badgeChotLich : BRAND_ASSETS.scheduleNotepad}
              alt={planner.isFinalized ? 'Chốt lịch' : 'Lịch trình chuyến đi'}
              referrerPolicy="no-referrer"
              className="w-12 h-12 sm:w-14 sm:h-14 object-contain shrink-0"
            />
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-semibold text-emerald-700">
                {planner.isFinalized ? 'Lịch trình đã chốt' : 'Tổng hợp chuyến đi'}
              </p>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-display leading-snug">
                {planner.tripTitle}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                {planner.area} · {formatTripDurationLabel(planner.numDays)} ·{' '}
                <span className="font-mono font-semibold text-slate-700 tabular-nums">
                  {days[0]?.fullLabel || planner.departureDateIso}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onBackToEditor('itinerary')}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Chỉnh sửa</span>
            </button>
            <button
              type="button"
              onClick={onCopySummary}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Copy className="w-4 h-4 shrink-0" />
              <span>Sao chép</span>
            </button>
            <button
              type="button"
              onClick={onExportPdf}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileDown className="w-4 h-4 shrink-0" />
              <span>Xuất PDF</span>
            </button>
          </div>
        </div>

        {/* Clean 4-Metric Strip (Responsive 2×2 gap on mobile, 4-col hairline on sm+) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-0 sm:divide-x divide-slate-100 border-t border-slate-100 pt-4">
          <div className="sm:pr-4">
            <p className="text-xs text-slate-500">Hoạt động</p>
            <p className="text-base sm:text-lg font-mono font-extrabold text-slate-900 tabular-nums mt-0.5">
              {planner.itinerary.length} mốc
            </p>
          </div>
          <div className="sm:px-4">
            <p className="text-xs text-slate-500">Hành trang</p>
            <p className="text-base sm:text-lg font-mono font-extrabold text-emerald-700 tabular-nums mt-0.5">
              {packedDone}/{packedTotal} ({packedPct}%)
            </p>
          </div>
          <div className="sm:px-4">
            <p className="text-xs text-slate-500">Dự kiến / người</p>
            <p className="text-base sm:text-lg font-mono font-extrabold text-slate-900 tabular-nums mt-0.5 truncate">
              {totalEst > 0 ? formatVnd(perPersonEst) : planner.inheritedBudgetLabel || '—'}
            </p>
          </div>
          <div className="sm:pl-4">
            <p className="text-xs text-slate-500">Thành viên</p>
            <p className="text-base sm:text-lg font-mono font-extrabold text-slate-900 tabular-nums mt-0.5">
              {room.members.length} người
            </p>
          </div>
        </div>
      </div>

      {/* Mobile-Only Section Switcher so mobile stays compact & thumb-friendly */}
      <div
        role="tablist"
        aria-label="Chuyển mục kết quả chuyến đi"
        className="grid grid-cols-3 gap-1 p-1 bg-slate-200/75 rounded-xl lg:hidden"
      >
        {(
          [
            { id: 'schedule', label: 'Lịch trình' },
            { id: 'packing', label: `Hành trang (${packedDone}/${packedTotal})` },
            { id: 'more', label: 'Chi phí & Việc' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={mobileSection === tab.id}
            onClick={() => setMobileSection(tab.id)}
            className={`min-h-[40px] px-2 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap truncate ${
              mobileSection === tab.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Main 2-Column Companion Grid on Desktop, Focused Tabbed Panel on Mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* LEFT 8 COLS: Scannable Multi-Day Schedule */}
        <div
          className={`lg:col-span-8 bg-white rounded-2xl border border-slate-200 overflow-hidden ${
            mobileSection === 'schedule' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <h3 className="text-base font-extrabold text-slate-900 font-display">
              Lịch trình theo ngày
            </h3>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
              <button
                type="button"
                onClick={() => setDayFilter('all')}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  dayFilter === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Tất cả ({days.length})
              </button>
              {days.map((d, idx) => (
                <button
                  key={d.dateIso}
                  type="button"
                  onClick={() => setDayFilter(idx)}
                  className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    dayFilter === idx
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Ngày {d.dayNumber}
                </button>
              ))}
            </div>
          </div>

          {planner.itinerary.length === 0 ? (
            <div className="p-8 sm:p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-700">
                Chưa có hoạt động nào trong lịch trình.
              </p>
              <button
                type="button"
                onClick={() => onBackToEditor('itinerary')}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Xếp lịch trình ngay</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {visibleDays.map((day) => {
                const dayIdx = day.dayNumber - 1;
                const dayItems = planner.itinerary
                  .filter((it) => it.dayIndex === dayIdx)
                  .sort((a, b) => (timeToMinutes(a.startTime) ?? 0) - (timeToMinutes(b.startTime) ?? 0));

                return (
                  <div key={day.dateIso} className="p-4 sm:p-5 space-y-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <h4 className="text-sm sm:text-base font-extrabold text-slate-900">
                        Ngày {day.dayNumber} · {day.fullLabel}
                      </h4>
                      <span className="text-xs font-mono text-slate-400 tabular-nums shrink-0">
                        {dayItems.length} hoạt động
                      </span>
                    </div>

                    {dayItems.length === 0 ? (
                      <p className="text-xs text-slate-400">Chưa xếp hoạt động cho ngày này.</p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {dayItems.map((item) => {
                          const sessionLabel =
                            DAY_SESSIONS.find((s) => s.id === item.session)?.label || '';
                          return (
                            <div
                              key={item.id}
                              className="py-3 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-start gap-1.5 sm:gap-4"
                            >
                              <div className="flex items-center justify-between sm:block sm:w-24 shrink-0 sm:pt-0.5">
                                <p className="text-xs font-mono font-bold text-slate-900 tabular-nums">
                                  {item.startTime} – {item.endTime}
                                </p>
                                <p className="text-[11px] text-slate-400">{sessionLabel}</p>
                              </div>

                              <div className="flex-1 min-w-0 space-y-0.5">
                                <div className="flex items-start justify-between gap-2">
                                  <p className="text-sm font-bold text-slate-900 leading-snug">
                                    {item.title}
                                  </p>
                                  {item.googleMapsUrl && (
                                    <a
                                      href={item.googleMapsUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="min-h-[32px] px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-orange-50 text-xs font-semibold text-orange-600 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                    >
                                      <span>Maps</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                                {item.address && (
                                  <p className="text-xs text-slate-600 flex items-center gap-1 min-w-0">
                                    <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                                    <span className="truncate">{item.address}</span>
                                  </p>
                                )}
                                {item.note && (
                                  <p className="text-xs text-slate-500 leading-relaxed">
                                    {item.note}
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT 4 COLS: Interactive Packing Checklist + Compact Cost & Tasks */}
        <aside className="lg:col-span-4 space-y-5">
          {/* Interactive Packing Checklist */}
          <div
            className={`bg-white rounded-2xl border border-slate-200 overflow-hidden ${
              mobileSection === 'packing' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="px-4 py-4 sm:px-5 border-b border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-slate-900">Hành trang cần mang</h3>
                <button
                  type="button"
                  onClick={() => onBackToEditor('packing')}
                  className="text-xs font-semibold text-orange-600 hover:text-orange-700 whitespace-nowrap"
                >
                  Chỉnh sửa →
                </button>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                <span>
                  {packedDone}/{packedTotal} đã đánh dấu
                </span>
                <span className="font-semibold text-emerald-700">{packedPct}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                  style={{ width: `${packedPct}%` }}
                />
              </div>
            </div>

            {planner.packingList.length === 0 ? (
              <p className="p-5 text-xs text-slate-500">Chưa chọn vật dụng nào.</p>
            ) : (
              <div className="p-4 space-y-4 lg:max-h-[420px] lg:overflow-y-auto">
                {PACKING_CATEGORIES.map((cat) => {
                  const items = planner.packingList.filter((i) => i.category === cat.id);
                  if (items.length === 0) return null;
                  return (
                    <div key={cat.id} className="space-y-1.5">
                      <p className="text-[11px] font-bold text-slate-400">{cat.label}</p>
                      <div className="space-y-1">
                        {items.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleTogglePackingItem(item.id)}
                            className="w-full min-h-[40px] py-1.5 px-2 -mx-2 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-2 text-left transition-colors"
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-4.5 h-4.5 rounded border flex items-center justify-center shrink-0 ${
                                  item.checked
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'bg-white border-slate-300'
                                }`}
                              >
                                {item.checked && <Check className="w-3 h-3" />}
                              </span>
                              <span
                                className={`text-xs sm:text-sm truncate ${
                                  item.checked
                                    ? 'line-through text-slate-400'
                                    : 'text-slate-800 font-medium'
                                }`}
                              >
                                {item.name}
                              </span>
                            </span>
                            <span className="text-xs font-mono text-slate-400 tabular-nums shrink-0">
                              ×{item.quantity}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Compact Cost & Remaining Tasks */}
          <div
            className={`bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 ${
              mobileSection === 'more' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="p-4 sm:p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-slate-900">Chi phí</h3>
                <button
                  type="button"
                  onClick={() => onBackToEditor('expenses')}
                  className="text-xs font-semibold text-orange-600 hover:text-orange-700 whitespace-nowrap"
                >
                  Chi tiết →
                </button>
              </div>
              <div className="space-y-1.5 text-xs sm:text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Tổng dự kiến</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {formatVnd(totalEst)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Thực tế đã chi</span>
                  <span className="font-mono font-bold text-orange-600 tabular-nums">
                    {formatVnd(totalAct)}
                  </span>
                </div>
                {planner.inheritedBudgetLabel && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Ngưỡng chung</span>
                    <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                      {planner.inheritedBudgetLabel}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 sm:p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Việc cần làm ({openTasks.length})
                </h3>
                <button
                  type="button"
                  onClick={() => onBackToEditor('tasks')}
                  className="text-xs font-semibold text-orange-600 hover:text-orange-700 whitespace-nowrap"
                >
                  {isHost ? 'Quản lý →' : 'Xem tất cả →'}
                </button>
              </div>

              {openTasks.length === 0 ? (
                <p className="text-xs text-emerald-700 font-medium">
                  Tất cả đầu việc chuẩn bị đã hoàn thành.
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700">
                  {openTasks.slice(0, 5).map((task) => (
                    <li key={task.id} className="flex items-baseline justify-between gap-2">
                      <span className="truncate">· {task.title}</span>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {task.assigneeName || 'Cả nhóm'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
