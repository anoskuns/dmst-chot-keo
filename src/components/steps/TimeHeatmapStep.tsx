import { memo, useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Clock,
  CloudCheck,
  Info,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { MemberRecord, RoomData } from '../../types/room';
import {
  calculateTimeSummary,
  getEffectiveTimePeriods,
  makeSlotKey,
} from '../../utils/calculations';

interface TimeHeatmapStepProps {
  room: RoomData;
  currentMember: MemberRecord;
  stepNumber: number;
  nextStepLabel: string;
  syncStatus?: 'idle' | 'saving' | 'saved' | 'error';
  syncError?: string | null;
  onRetrySync?: () => void;
  onToggleSlot: (slotKey: string) => void;
  onSetSlots: (slotKeys: string[]) => void;
  onNextStep: () => void;
}

function getCellHeatClass(count: number, total: number, isMine: boolean): string {
  const ratio = total > 0 ? count / total : 0;
  if (isMine) {
    if (ratio >= 0.75) {
      return 'bg-emerald-700 text-white border-orange-500 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.28)]';
    }
    if (ratio >= 0.4) {
      return 'bg-emerald-600 text-white border-orange-500 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.28)]';
    }
    return 'bg-orange-600 text-white border-orange-700 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.25)]';
  }

  if (count === 0) {
    return 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50';
  }
  if (ratio >= 0.75) {
    return 'bg-emerald-100 text-emerald-950 border-emerald-300 hover:bg-emerald-200/80';
  }
  if (ratio >= 0.4) {
    return 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100/80';
  }
  return 'bg-slate-100 text-slate-800 border-slate-200 hover:bg-slate-200/70';
}

interface HeatmapCellButtonProps {
  slotKey: string;
  count: number;
  totalMembers: number;
  isMine: boolean;
  isTop: boolean;
  disabled: boolean;
  ariaLabel: string;
  variant: 'day' | 'grid';
  dayCaption?: string;
  onSelect: (slotKey: string) => void;
  onInspect: (slotKey: string) => void;
}

const HeatmapCellButton = memo(function HeatmapCellButton({
  slotKey,
  count,
  totalMembers,
  isMine,
  isTop,
  disabled,
  ariaLabel,
  variant,
  dayCaption,
  onSelect,
  onInspect,
}: HeatmapCellButtonProps) {
  const heatClass = getCellHeatClass(count, totalMembers, isMine);
  const sizeClass =
    variant === 'day'
      ? 'min-h-[86px] p-3'
      : 'min-h-[68px] sm:min-h-[76px] p-2';

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onSelect(slotKey)}
      onMouseEnter={() => onInspect(slotKey)}
      aria-pressed={isMine}
      aria-label={ariaLabel}
      className={`${sizeClass} rounded-2xl border-2 flex flex-col items-center justify-center gap-1 select-none transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.97] disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${heatClass}`}
    >
      {dayCaption && (
        <span className="text-xs font-bold uppercase tracking-wide opacity-90">
          {dayCaption}
        </span>
      )}
      <span
        className={`${
          variant === 'day' ? 'text-lg font-extrabold' : 'text-sm sm:text-base font-bold'
        } font-mono tabular-nums leading-none`}
      >
        {count}/{totalMembers}
      </span>
      <span className="text-[11px] font-medium leading-tight inline-flex items-center gap-0.5">
        {isMine ? (
          <>
            <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Rảnh</span>
          </>
        ) : isTop ? (
          <span>Đông nhất</span>
        ) : (
          <span className="opacity-75">Chọn</span>
        )}
      </span>
    </button>
  );
});

export function TimeHeatmapStep({
  room,
  currentMember,
  stepNumber,
  nextStepLabel,
  syncStatus = 'idle',
  syncError = null,
  onRetrySync,
  onToggleSlot,
  onSetSlots,
  onNextStep,
}: TimeHeatmapStepProps) {
  const timeSummary = useMemo(() => calculateTimeSummary(room), [room]);
  const activePeriods = useMemo(() => getEffectiveTimePeriods(room), [room]);
  const mySlotsSet = useMemo(
    () => new Set(currentMember.availableSlots),
    [currentMember.availableSlots]
  );

  const isDayOnlyMode =
    room.useTimeSlots === false ||
    (activePeriods.length === 1 && activePeriods[0].id === 'allday');
  const hasEveningSlot = activePeriods.some((p) => p.id === 'toi');
  const [inspectedSlotKey, setInspectedSlotKey] = useState<string | null>(null);
  const myCount = currentMember.availableSlots.length;
  const onToggleSlotRef = useRef(onToggleSlot);
  onToggleSlotRef.current = onToggleSlot;

  const handleSelectCell = useCallback((slotKey: string) => {
    setInspectedSlotKey(slotKey);
    onToggleSlotRef.current(slotKey);
  }, []);

  const handleInspectCell = useCallback((slotKey: string) => {
    setInspectedSlotKey((prev) => (prev === slotKey ? prev : slotKey));
  }, []);

  const handleQuickSelectPreset = () => {
    if (room.isLocked) return;
    if (isDayOnlyMode) {
      const allDayKeys = room.days.map((d) => makeSlotKey(d.dateIso, 'allday'));
      onSetSlots(allDayKeys);
      return;
    }
    const targetPeriodId = hasEveningSlot ? 'toi' : activePeriods[0]?.id;
    if (!targetPeriodId) return;
    const keys = room.days.map((d) => makeSlotKey(d.dateIso, targetPeriodId));
    const merged = Array.from(new Set([...currentMember.availableSlots, ...keys]));
    onSetSlots(merged);
  };

  const handleClearMySlots = () => {
    if (room.isLocked) return;
    onSetSlots([]);
  };

  const inspectedStat = inspectedSlotKey ? timeSummary.slotStats[inspectedSlotKey] : null;

  return (
    <section className="space-y-6">
      {/* Header & Progress */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold text-orange-600">
              Bước {stepNumber} · Chọn thời gian rảnh · {timeSummary.submittedCount}/
              {timeSummary.totalMembers} đã phản hồi
            </p>
            {!room.isDemo && syncStatus === 'saving' && (
              <span
                role="status"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800"
              >
                <Loader2 className="w-3 h-3 animate-spin shrink-0" aria-hidden="true" />
                <span>Đang lưu...</span>
              </span>
            )}
            {!room.isDemo && syncStatus === 'saved' && (
              <span
                role="status"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-800"
              >
                <CloudCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Đã đồng bộ</span>
              </span>
            )}
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            {isDayOnlyMode ? 'Chọn ngày bạn rảnh' : 'Chọn giờ bạn rảnh'}
          </h2>
        </div>

        {!room.isLocked && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleQuickSelectPreset}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              {isDayOnlyMode
                ? 'Chọn tất cả ngày'
                : hasEveningSlot
                  ? 'Chọn tất cả buổi tối'
                  : `Chọn tất cả ${activePeriods[0]?.label ?? ''}`}
            </button>
            {myCount > 0 && (
              <button
                type="button"
                onClick={handleClearMySlots}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 text-xs font-medium inline-flex items-center gap-1 hover:text-rose-700 hover:border-rose-200 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Xóa chọn</span>
              </button>
            )}
          </div>
        )}
      </div>

      {room.isLocked && (
        <div className="rounded-2xl bg-slate-100 border border-slate-200 p-3.5 flex items-center gap-2.5 text-sm text-slate-700">
          <Lock className="w-4 h-4 text-slate-600 shrink-0" />
          <span>Phòng đã khóa bình chọn.</span>
        </div>
      )}

      {!room.isDemo && syncStatus === 'error' && syncError && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-rose-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span className="font-medium leading-snug">{syncError}</span>
          </div>
          {onRetrySync && (
            <button
              type="button"
              onClick={onRetrySync}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Thử lưu lại</span>
            </button>
          )}
        </div>
      )}

      {/* Heatmap Grid Card (CSS layout/style containment for 60fps interactions) */}
      <div className="heatmap-grid-region bg-white rounded-3xl border border-slate-200 p-4 sm:p-6 space-y-5">
        {isDayOnlyMode ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3">
            {room.days.map((day) => {
              const key = makeSlotKey(day.dateIso, 'allday');
              const stat = timeSummary.slotStats[key];
              const count = stat?.count || 0;
              const isMine = mySlotsSet.has(key);
              const isTop =
                timeSummary.maxCount > 0 &&
                count === timeSummary.maxCount &&
                timeSummary.status !== 'waiting';

              return (
                <HeatmapCellButton
                  key={key}
                  slotKey={key}
                  count={count}
                  totalMembers={timeSummary.totalMembers}
                  isMine={isMine}
                  isTop={isTop}
                  disabled={room.isLocked}
                  variant="day"
                  dayCaption={`${day.shortWeekday} · ${day.shortDate}`}
                  ariaLabel={`${day.fullLabel}: ${count} trên ${timeSummary.totalMembers} người rảnh${isMine ? ', bạn đã chọn' : ''}`}
                  onSelect={handleSelectCell}
                  onInspect={handleInspectCell}
                />
              );
            })}
          </div>
        ) : (
          <div className="overflow-x-auto -mx-2 px-2 pb-1">
            <div
              className="grid gap-2 sm:gap-3"
              style={{
                gridTemplateColumns: `minmax(102px, 128px) repeat(${room.days.length}, minmax(74px, 1fr))`,
              }}
            >
              {/* Corner Cell (Sticky Left on Mobile Horizontal Scroll) */}
              <div className="sticky left-0 z-10 bg-white flex items-end pb-2 pr-2 text-xs font-semibold text-slate-500">
                Khung giờ
              </div>

              {/* Day Column Headers */}
              {room.days.map((day) => (
                <div key={day.dateIso} className="text-center pb-2">
                  <p className="text-sm font-bold text-slate-900">{day.shortWeekday}</p>
                  <p className="text-xs font-mono text-slate-500 tabular-nums">{day.shortDate}</p>
                </div>
              ))}

              {/* Period Rows */}
              {activePeriods.map((period) => (
                <div key={period.id} className="contents">
                  {/* Row label (Sticky Left on Mobile Horizontal Scroll) */}
                  <div className="sticky left-0 z-10 bg-white flex flex-col justify-center pr-2 py-1 border-r border-slate-100/80">
                    <span className="text-sm font-bold text-slate-900">{period.label}</span>
                    {period.range && (
                      <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                        {period.range}
                      </span>
                    )}
                  </div>

                  {/* Day Cells */}
                  {room.days.map((day) => {
                    const key = makeSlotKey(day.dateIso, period.id);
                    const stat = timeSummary.slotStats[key];
                    const count = stat?.count || 0;
                    const isMine = mySlotsSet.has(key);
                    const isTop =
                      timeSummary.maxCount > 0 &&
                      count === timeSummary.maxCount &&
                      timeSummary.status !== 'waiting';

                    return (
                      <HeatmapCellButton
                        key={key}
                        slotKey={key}
                        count={count}
                        totalMembers={timeSummary.totalMembers}
                        isMine={isMine}
                        isTop={isTop}
                        disabled={room.isLocked}
                        variant="grid"
                        ariaLabel={`${period.label} ${day.fullLabel}: ${count} trên ${timeSummary.totalMembers} người rảnh${isMine ? ', bạn đã chọn' : ''}`}
                        onSelect={handleSelectCell}
                        onInspect={handleInspectCell}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Legend & Inspected Slot Info (Unboxed clean metadata) */}
        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-white border border-slate-300 inline-block" />
              0 người
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-emerald-100 border border-emerald-300 inline-block" />
              Nhiều người rảnh
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-emerald-700 border-2 border-orange-500 inline-block" />
              Bạn đã chọn ({myCount} {isDayOnlyMode ? 'ngày' : 'buổi'})
            </span>
          </div>

          {inspectedStat && (
            <p className="text-xs text-slate-700">
              <span className="font-semibold">{inspectedStat.label}:</span>{' '}
              {inspectedStat.count > 0
                ? `${inspectedStat.voters.join(', ')} rảnh`
                : 'Chưa có ai chọn khung giờ này'}
            </p>
          )}
        </div>
      </div>

      {/* Live Group Time Synthesis */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-2">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Clock className="w-4 h-4 text-orange-600 shrink-0" aria-hidden="true" />
          <span>Tổng hợp thời gian hiện tại</span>
        </div>

        {timeSummary.status === 'waiting' && (
          <div className="flex items-start gap-2 text-sm text-amber-800">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p>{timeSummary.waitingReason || 'Đang chờ thêm phản hồi từ các thành viên.'}</p>
          </div>
        )}

        {timeSummary.status === 'winner' && timeSummary.topSlots[0] && (
          <p className="text-sm text-slate-700">
            Đang dẫn đầu:{' '}
            <strong className="text-emerald-800">{timeSummary.topSlots[0].label}</strong> với{' '}
            <strong className="font-mono tabular-nums">
              {timeSummary.topSlots[0].count}/{timeSummary.totalMembers}
            </strong>{' '}
            người rảnh ({timeSummary.topSlots[0].voters.join(', ')}).
          </p>
        )}

        {timeSummary.status === 'tie' && (
          <div className="space-y-1.5 text-sm text-slate-700">
            <p className="font-semibold text-amber-800">
              Đồng hạng ({timeSummary.maxCount}/{timeSummary.totalMembers} người rảnh):
            </p>
            <ul className="space-y-1 pl-4 list-disc text-slate-700">
              {timeSummary.topSlots.map((slot) => (
                <li key={slot.slotKey}>
                  <span className="font-semibold text-slate-900">{slot.label}</span> —{' '}
                  {slot.voters.join(', ')}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Step Footer CTA (Desktop only; Mobile uses fixed bottom app bar) */}
      <div className="hidden sm:flex sm:items-center justify-between gap-3 pt-1">
        <p className="text-sm text-slate-600">
          {myCount > 0 ? (
            <>
              Đã chọn <strong className="text-slate-900 tabular-nums">{myCount}</strong>{' '}
              {isDayOnlyMode ? 'ngày' : 'khung giờ'}
            </>
          ) : (
            isDayOnlyMode ? 'Chưa chọn ngày nào' : 'Chưa chọn khung giờ nào'
          )}
        </p>

        <button
          type="button"
          onClick={onNextStep}
          className="min-h-[48px] px-6 py-3 rounded-2xl bg-orange-600 text-white font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2 hover:bg-orange-700 active:scale-[0.98] transition-all whitespace-nowrap"
        >
          <span>Tiếp tục: {nextStepLabel}</span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </section>
  );
}
