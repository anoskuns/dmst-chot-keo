import { useMemo, useState } from 'react';
import { Calendar, Check, ChevronLeft, ChevronRight, Clock, Plus, X } from 'lucide-react';
import { TimePeriod } from '../types/room';
import { buildRoomDayFromIso, TIME_PERIODS } from '../utils/calculations';

const MAX_SELECTED_DAYS = 31;
const MAX_TIME_SLOTS = 12;
const WEEKDAY_HEADERS = ['THỨ 2', 'THỨ 3', 'THỨ 4', 'THỨ 5', 'THỨ 6', 'THỨ 7', 'CN'];

function toLocalDateIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoToLocalDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function getTodayIso(): string {
  return toLocalDateIso(new Date());
}

/**
 * Builds the 42-cell (6 rows × 7 cols, Mon → Sun) grid for a given year & 0-indexed month.
 */
function buildMonthGrid(year: number, monthIndex: number): Array<{
  dateIso: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}> {
  const firstDay = new Date(year, monthIndex, 1);
  // Convert JS Sun=0..Sat=6 into Mon=0..Sun=6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(year, monthIndex, 1 - startOffset);

  const cells: Array<{ dateIso: string; dayNumber: number; inCurrentMonth: boolean }> = [];
  for (let i = 0; i < 42; i++) {
    const dt = new Date(gridStart);
    dt.setDate(gridStart.getDate() + i);
    cells.push({
      dateIso: toLocalDateIso(dt),
      dayNumber: dt.getDate(),
      inCurrentMonth: dt.getMonth() === monthIndex,
    });
  }
  return cells;
}

interface ScheduleSetupPickerProps {
  selectedDates: string[];
  onChangeDates: (nextDates: string[]) => void;
  useTimeSlots: boolean;
  onChangeUseTimeSlots: (enabled: boolean) => void;
  timeSlots: TimePeriod[];
  onChangeTimeSlots: (nextSlots: TimePeriod[]) => void;
  error?: string;
}

export function ScheduleSetupPicker({
  selectedDates,
  onChangeDates,
  useTimeSlots,
  onChangeUseTimeSlots,
  timeSlots,
  onChangeTimeSlots,
  error,
}: ScheduleSetupPickerProps) {
  const todayIso = useMemo(() => getTodayIso(), []);
  const initialDate = useMemo(
    () => (selectedDates[0] ? parseIsoToLocalDate(selectedDates[0]) : new Date()),
    // Initialize viewed month once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [selectionMode, setSelectionMode] = useState<'single' | 'range'>('single');
  const [rangeAnchorIso, setRangeAnchorIso] = useState<string | null>(null);
  const [dateNotice, setDateNotice] = useState('');

  // Custom time slot collapsible input
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customLabel, setCustomLabel] = useState('');
  const [customRange, setCustomRange] = useState('');
  const [slotNotice, setSlotNotice] = useState('');

  const selectedSet = useMemo(() => new Set(selectedDates), [selectedDates]);
  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const sortedSelectedDays = useMemo(
    () =>
      [...selectedDates]
        .sort()
        .map((iso) => buildRoomDayFromIso(iso))
        .filter((d): d is NonNullable<typeof d> => Boolean(d)),
    [selectedDates]
  );

  const presetIds = useMemo(() => new Set(TIME_PERIODS.map((p) => p.id)), []);
  const customSlots = useMemo(
    () => timeSlots.filter((s) => !presetIds.has(s.id)),
    [timeSlots, presetIds]
  );

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDay = (dateIso: string) => {
    if (dateIso < todayIso) return;
    setDateNotice('');

    if (selectionMode === 'range') {
      if (!rangeAnchorIso) {
        setRangeAnchorIso(dateIso);
        if (!selectedSet.has(dateIso)) {
          onChangeDates([dateIso]);
        }
        return;
      }

      const startIso = rangeAnchorIso <= dateIso ? rangeAnchorIso : dateIso;
      const endIso = rangeAnchorIso <= dateIso ? dateIso : rangeAnchorIso;
      const startDt = parseIsoToLocalDate(startIso);
      const endDt = parseIsoToLocalDate(endIso);
      const rangeDates: string[] = [];

      const cursor = new Date(startDt);
      while (cursor <= endDt && rangeDates.length < MAX_SELECTED_DAYS) {
        const iso = toLocalDateIso(cursor);
        if (iso >= todayIso) {
          rangeDates.push(iso);
        }
        cursor.setDate(cursor.getDate() + 1);
      }

      if (cursor <= endDt) {
        setDateNotice(`Tối đa chọn ${MAX_SELECTED_DAYS} ngày cho mỗi phòng.`);
      }

      onChangeDates(rangeDates);
      setRangeAnchorIso(null);
      return;
    }

    // Single toggle mode (free multi-select)
    if (selectedSet.has(dateIso)) {
      onChangeDates(selectedDates.filter((d) => d !== dateIso));
      return;
    }

    if (selectedDates.length >= MAX_SELECTED_DAYS) {
      setDateNotice(`Tối đa chọn ${MAX_SELECTED_DAYS} ngày cho mỗi phòng.`);
      return;
    }

    onChangeDates([...selectedDates, dateIso].sort());
  };

  const handleQuickWeekend = () => {
    setDateNotice('');
    setRangeAnchorIso(null);
    const base = new Date();
    const dates: string[] = [];
    // Pick upcoming Fri, Sat, Sun (or Sat, Sun if already Sat/Sun)
    for (let i = 0; i < 10 && dates.length < 3; i++) {
      const dt = new Date(base);
      dt.setDate(base.getDate() + i);
      const dow = dt.getDay();
      if (dow === 5 || dow === 6 || dow === 0) {
        dates.push(toLocalDateIso(dt));
      } else if (dates.length > 0) {
        break;
      }
    }
    if (dates.length > 0) {
      const first = parseIsoToLocalDate(dates[0]);
      setViewYear(first.getFullYear());
      setViewMonth(first.getMonth());
      onChangeDates(dates);
    }
  };

  const handleQuickWeek = () => {
    setDateNotice('');
    setRangeAnchorIso(null);
    const base = new Date();
    const dates: string[] = [];
    for (let i = 0; i < 7; i++) {
      const dt = new Date(base);
      dt.setDate(base.getDate() + i);
      dates.push(toLocalDateIso(dt));
    }
    setViewYear(base.getFullYear());
    setViewMonth(base.getMonth());
    onChangeDates(dates);
  };

  const handleQuickMonth = () => {
    setDateNotice('');
    setRangeAnchorIso(null);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const dates: string[] = [];
    for (let day = 1; day <= daysInMonth && dates.length < MAX_SELECTED_DAYS; day++) {
      const iso = toLocalDateIso(new Date(viewYear, viewMonth, day));
      if (iso >= todayIso) {
        dates.push(iso);
      }
    }
    if (dates.length === 0) {
      // Viewed month is completely in the past -> jump to current month and select remaining days
      const now = new Date();
      const y = now.getFullYear();
      const m = now.getMonth();
      const total = new Date(y, m + 1, 0).getDate();
      for (let day = now.getDate(); day <= total && dates.length < MAX_SELECTED_DAYS; day++) {
        dates.push(toLocalDateIso(new Date(y, m, day)));
      }
      setViewYear(y);
      setViewMonth(m);
    }
    onChangeDates(dates);
  };

  const handleJumpToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setRangeAnchorIso(null);
    setDateNotice('');
    if (!selectedSet.has(todayIso)) {
      if (selectedDates.length < MAX_SELECTED_DAYS) {
        onChangeDates([...selectedDates, todayIso].sort());
      }
    }
  };

  const handleTogglePresetSlot = (preset: TimePeriod) => {
    setSlotNotice('');
    const exists = timeSlots.some((s) => s.id === preset.id);
    if (exists) {
      if (timeSlots.length <= 1) {
        setSlotNotice('Cần giữ ít nhất 1 khung giờ khi bật chế độ khung giờ.');
        return;
      }
      onChangeTimeSlots(timeSlots.filter((s) => s.id !== preset.id));
    } else {
      if (timeSlots.length >= MAX_TIME_SLOTS) {
        setSlotNotice(`Tối đa ${MAX_TIME_SLOTS} khung giờ.`);
        return;
      }
      // Keep canonical preset order, then custom slots
      const next = [...timeSlots, preset];
      const orderedPresets = TIME_PERIODS.filter((p) => next.some((n) => n.id === p.id));
      const others = next.filter((n) => !presetIds.has(n.id));
      onChangeTimeSlots([...orderedPresets, ...others]);
    }
  };

  const handleAddCustomSlot = () => {
    setSlotNotice('');
    const cleanLabel = customLabel.trim();
    const cleanRange = customRange.trim();
    if (!cleanLabel) {
      setSlotNotice('Nhập tên hoặc mốc giờ (ví dụ: 19:00 – 21:00 hoặc Khuya).');
      return;
    }
    if (timeSlots.length >= MAX_TIME_SLOTS) {
      setSlotNotice(`Tối đa ${MAX_TIME_SLOTS} khung giờ.`);
      return;
    }

    const idBase = cleanLabel
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 14);
    const uniqueId = `c-${idBase || 'gio'}-${Date.now().toString(36).slice(-4)}`;

    onChangeTimeSlots([
      ...timeSlots,
      {
        id: uniqueId,
        label: cleanLabel.slice(0, 24),
        range: cleanRange.slice(0, 24),
      },
    ]);
    setCustomLabel('');
    setCustomRange('');
    setShowCustomForm(false);
  };

  const handleRemoveCustomSlot = (id: string) => {
    setSlotNotice('');
    if (timeSlots.length <= 1) {
      setSlotNotice('Cần giữ ít nhất 1 khung giờ khi bật chế độ khung giờ.');
      return;
    }
    onChangeTimeSlots(timeSlots.filter((s) => s.id !== id));
  };

  const handleToggleTimeSlots = () => {
    const next = !useTimeSlots;
    onChangeUseTimeSlots(next);
    if (next && timeSlots.length === 0) {
      onChangeTimeSlots([...TIME_PERIODS]);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
      {/* Clean Header (Zero Subtitle) */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
            <Calendar className="w-4 h-4" aria-hidden="true" />
          </span>
          <h2 className="text-sm font-bold text-slate-900">Chọn ngày dự kiến</h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleQuickWeekend}
            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-orange-50 hover:border-orange-200 hover:text-orange-700 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap"
          >
            Cuối tuần
          </button>
          <button
            type="button"
            onClick={handleQuickWeek}
            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-orange-50 hover:border-orange-200 hover:text-orange-700 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap"
          >
            Cả tuần
          </button>
          <button
            type="button"
            onClick={handleQuickMonth}
            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-orange-50 hover:border-orange-200 hover:text-orange-700 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap"
          >
            Cả tháng
          </button>
        </div>
      </div>

      {/* 2-Column Body: Calendar (Left) + Intra-day Time Slots (Right) */}
      <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-slate-200">
        {/* LEFT: Interactive Calendar */}
        <div className="md:col-span-6 p-4 space-y-3">
          {/* Compact Mode Switcher + Clear */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => {
                  setSelectionMode('single');
                  setRangeAnchorIso(null);
                }}
                className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold transition-all whitespace-nowrap ${
                  selectionMode === 'single'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Từng ngày
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectionMode('range');
                  setRangeAnchorIso(null);
                }}
                className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold transition-all whitespace-nowrap ${
                  selectionMode === 'range'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Khoảng ngày
              </button>
            </div>

            {rangeAnchorIso ? (
              <span className="text-[11px] font-semibold text-orange-600 whitespace-nowrap">
                {buildRoomDayFromIso(rangeAnchorIso)?.shortDate} → chọn ngày cuối
              </span>
            ) : (
              selectedDates.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeDates([]);
                    setRangeAnchorIso(null);
                    setDateNotice('');
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-rose-600 transition-colors whitespace-nowrap"
                >
                  Xóa ({selectedDates.length})
                </button>
              )
            )}
          </div>

          {/* Month Navigation */}
          <div className="flex items-center justify-between px-1">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="Tháng trước"
              className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-600 inline-flex items-center justify-center transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-bold text-slate-900">
              Tháng {viewMonth + 1} {viewYear}
            </span>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="Tháng sau"
              className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-600 inline-flex items-center justify-center transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAY_HEADERS.map((label) => (
              <div
                key={label}
                className="text-[10px] font-semibold tracking-wide text-slate-400 py-0.5"
              >
                {label}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1.5">
            {cells.map((cell) => {
              const isPast = cell.dateIso < todayIso;
              const isToday = cell.dateIso === todayIso;
              const isSelected = selectedSet.has(cell.dateIso);
              const isRangeAnchor = rangeAnchorIso === cell.dateIso;

              return (
                <button
                  key={cell.dateIso}
                  type="button"
                  disabled={isPast}
                  onClick={() => handleSelectDay(cell.dateIso)}
                  aria-pressed={isSelected}
                  aria-label={`Ngày ${cell.dateIso}`}
                  className={`relative h-9 rounded-xl text-xs font-semibold tabular-nums flex flex-col items-center justify-center transition-all border ${
                    isPast
                      ? 'border-transparent text-slate-300 cursor-not-allowed'
                      : isSelected
                        ? 'bg-orange-600 text-white border-orange-600 shadow-xs hover:bg-orange-700'
                        : isToday
                          ? 'bg-orange-50/70 text-orange-700 border-orange-400 hover:bg-orange-100/70'
                          : cell.inCurrentMonth
                            ? 'bg-white text-slate-800 border-slate-200 hover:border-orange-300 hover:bg-orange-50/40'
                            : 'bg-white text-slate-400 border-dashed border-slate-200 hover:border-orange-200 hover:text-slate-700'
                  } ${isRangeAnchor ? 'ring-2 ring-orange-500 ring-offset-1' : ''}`}
                >
                  <span>{cell.dayNumber}</span>
                  {isToday && (
                    <span
                      className={`w-1 h-1 rounded-full mt-0.5 ${
                        isSelected ? 'bg-white' : 'bg-orange-500'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Today Button */}
          <button
            type="button"
            onClick={handleJumpToday}
            className="w-full h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
          >
            Hôm nay
          </button>

          {(dateNotice || error) && (
            <p className="text-xs font-medium text-rose-600" role="alert">
              {error || dateNotice}
            </p>
          )}
        </div>

        {/* RIGHT: Clean Intra-day Time Slots Panel */}
        <div className="md:col-span-6 flex flex-col bg-slate-50/35">
          {/* Panel Header with Toggle (Zero Subtitle) */}
          <div className="px-4 py-3 border-b border-slate-200 bg-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="text-sm font-bold text-slate-900 truncate">Khung giờ</span>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={useTimeSlots}
              aria-label="Bật hoặc tắt khung giờ trong ngày"
              onClick={handleToggleTimeSlots}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 ${
                useTimeSlots ? 'bg-orange-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                  useTimeSlots ? 'translate-x-5.5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>

          {/* Panel Body */}
          <div className="flex-1 p-4 flex flex-col">
            {sortedSelectedDays.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8 gap-2">
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center">
                  <Calendar className="w-5 h-5" aria-hidden="true" />
                </div>
                <p className="text-xs font-semibold text-slate-600">Chưa chọn ngày nào</p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {/* Compact Selected Days Chips */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {sortedSelectedDays.slice(0, 6).map((day) => (
                    <span
                      key={day.dateIso}
                      className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-800"
                    >
                      <span>
                        {day.shortWeekday} {day.shortDate}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeDates(selectedDates.filter((d) => d !== day.dateIso))
                        }
                        aria-label={`Bỏ ngày ${day.fullLabel}`}
                        className="text-slate-400 hover:text-rose-600 transition-colors"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                  {sortedSelectedDays.length > 6 && (
                    <span className="inline-flex items-center rounded-lg bg-orange-50 border border-orange-200 px-2 py-1 text-[11px] font-semibold text-orange-700">
                      +{sortedSelectedDays.length - 6} ngày
                    </span>
                  )}
                </div>

                {!useTimeSlots ? (
                  <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-600">
                    Bình chọn theo cả ngày ({sortedSelectedDays.length} ngày)
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {/* 4 Preset Slots */}
                    <div className="grid grid-cols-2 gap-2">
                      {TIME_PERIODS.map((preset) => {
                        const active = timeSlots.some((s) => s.id === preset.id);
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => handleTogglePresetSlot(preset)}
                            className={`px-3 py-2 rounded-xl border text-left transition-all ${
                              active
                                ? 'bg-orange-50 border-orange-400 text-orange-950'
                                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold">{preset.label}</span>
                              {active && <Check className="w-3.5 h-3.5 text-orange-600 shrink-0" />}
                            </div>
                            <p className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5">
                              {preset.range}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    {/* Custom Added Slots */}
                    {customSlots.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {customSlots.map((slot) => (
                          <span
                            key={slot.id}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 text-white px-2.5 py-1 text-xs font-semibold"
                          >
                            <span>
                              {slot.label}
                              {slot.range ? ` (${slot.range})` : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveCustomSlot(slot.id)}
                              aria-label={`Xóa khung giờ ${slot.label}`}
                              className="text-white/70 hover:text-white"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Collapsible "+ Thêm giờ" Action */}
                    {!showCustomForm ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSlotNotice('');
                          setShowCustomForm(true);
                        }}
                        className="h-8 px-3 rounded-xl border border-dashed border-slate-300 bg-white hover:border-orange-400 hover:text-orange-700 text-slate-600 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Thêm giờ</span>
                      </button>
                    ) : (
                      <div className="rounded-xl border border-slate-200 bg-white p-2.5 space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            value={customLabel}
                            onChange={(e) => setCustomLabel(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddCustomSlot();
                              }
                            }}
                            placeholder="Tên (vd: Khuya)"
                            maxLength={24}
                            autoFocus
                            className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
                          />
                          <input
                            type="text"
                            value={customRange}
                            onChange={(e) => setCustomRange(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddCustomSlot();
                              }
                            }}
                            placeholder="Giờ (vd: 21:00 – 23:00)"
                            maxLength={24}
                            className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
                          />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleAddCustomSlot}
                            className="h-7 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Thêm</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowCustomForm(false);
                              setCustomLabel('');
                              setCustomRange('');
                              setSlotNotice('');
                            }}
                            className="h-7 px-2.5 rounded-lg text-slate-500 hover:text-slate-800 text-xs font-medium"
                          >
                            Hủy
                          </button>
                        </div>
                      </div>
                    )}

                    {slotNotice && (
                      <p className="text-[11px] font-medium text-rose-600" role="alert">
                        {slotNotice}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
