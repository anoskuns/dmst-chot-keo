import { useState } from 'react';
import { formatNumberInput, formatVnd, parseVndInput } from '../utils/calculations';

export const MIN_BUDGET_VND = 50_000;
export const MAX_BUDGET_VND = 100_000_000;

const THUMB_SIZE_PX = 24;
const THUMB_HALF_PX = THUMB_SIZE_PX / 2;

const BUDGET_STOPS: number[] = [
  50_000, 100_000, 150_000, 200_000, 250_000, 300_000, 350_000, 400_000, 450_000, 500_000,
  600_000, 700_000, 800_000, 900_000, 1_000_000,
  1_250_000, 1_500_000, 2_000_000, 2_500_000, 3_000_000, 4_000_000, 5_000_000,
  6_000_000, 7_000_000, 8_000_000, 9_000_000, 10_000_000,
  12_000_000, 15_000_000, 20_000_000, 25_000_000, 30_000_000,
  40_000_000, 50_000_000, 60_000_000, 70_000_000, 80_000_000, 90_000_000, 100_000_000,
];

const QUICK_PRESETS = [100_000, 200_000, 500_000, 1_000_000, 5_000_000, 20_000_000];

const SLIDER_MARKS = [50_000, 500_000, 5_000_000, 100_000_000].map((amount) => {
  const index = BUDGET_STOPS.indexOf(amount);
  const ratio = index >= 0 ? index / (BUDGET_STOPS.length - 1) : 0;
  return {
    amount,
    index,
    ratio,
    label: formatShortPreset(amount),
  };
});

function amountToSliderIndex(amount: number): number {
  const clamped = Math.max(MIN_BUDGET_VND, Math.min(MAX_BUDGET_VND, amount));
  let closestIdx = 0;
  let minDiff = Math.abs(BUDGET_STOPS[0] - clamped);
  for (let i = 1; i < BUDGET_STOPS.length; i++) {
    const diff = Math.abs(BUDGET_STOPS[i] - clamped);
    if (diff < minDiff) {
      minDiff = diff;
      closestIdx = i;
    }
  }
  return closestIdx;
}

function formatShortPreset(amount: number): string {
  if (amount >= 1_000_000) return `${amount / 1_000_000}tr`;
  return `${amount / 1_000}k`;
}

function getThumbCenterCalc(ratio: number): string {
  return `calc(${THUMB_HALF_PX}px + (100% - ${THUMB_SIZE_PX}px) * ${ratio})`;
}

interface BudgetSliderInputProps {
  id: string;
  label: string;
  valueVnd: number | null;
  rawInput: string;
  disabled?: boolean;
  hideSelectedState?: boolean;
  error?: string;
  onChangeAmount: (nextAmountVnd: number, formattedText: string) => void;
  onCommitAmount?: (nextAmountVnd: number, formattedText: string) => void;
  onChangeRawInput: (nextFormattedText: string) => void;
}

export function BudgetSliderInput({
  id,
  label,
  valueVnd,
  rawInput,
  disabled = false,
  hideSelectedState = false,
  error,
  onChangeAmount,
  onCommitAmount,
  onChangeRawInput,
}: BudgetSliderInputProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  const parsedFromInput = parseVndInput(rawInput);
  const activeAmount =
    parsedFromInput >= MIN_BUDGET_VND
      ? Math.min(MAX_BUDGET_VND, parsedFromInput)
      : !hideSelectedState && valueVnd && valueVnd >= MIN_BUDGET_VND
        ? Math.min(MAX_BUDGET_VND, valueVnd)
        : 200_000;

  const sliderIdx = amountToSliderIndex(activeAmount);
  const maxIndex = BUDGET_STOPS.length - 1;
  const activeRatio = sliderIdx / maxIndex;
  const thumbCenterExpr = getThumbCenterCalc(activeRatio);
  const hasVisibleValue = parsedFromInput > 0 || (!hideSelectedState && valueVnd !== null);
  const displayAmount = parsedFromInput > 0 ? parsedFromInput : activeAmount;
  const showFloatingTooltip = !disabled && (isDragging || isFocused);

  const commitValue = (nextAmount: number) => {
    const formatted = nextAmount.toLocaleString('vi-VN');
    if (onCommitAmount) {
      onCommitAmount(nextAmount, formatted);
    } else {
      onChangeAmount(nextAmount, formatted);
    }
  };

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label htmlFor={`${id}-slider`} className="text-sm font-semibold text-slate-900">
          {label}
        </label>
        <span className="text-xl sm:text-2xl font-mono font-extrabold text-orange-600 tabular-nums">
          {hasVisibleValue ? formatVnd(displayAmount) : '—'}
        </span>
      </div>

      {/* Range Slider (50.000 ₫ -> 100.000.000 ₫) with exact thumb-center scale alignment */}
      <div className="rounded-2xl bg-slate-50 border border-slate-200 px-4 pt-5 pb-3.5 space-y-1.5">
        <div className="relative flex items-center h-10">
          {/* Floating Live Value Bubble while dragging or focused */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -top-7 z-20 -translate-x-1/2 transition-opacity duration-150 ${
              showFloatingTooltip ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              left: `clamp(48px, ${thumbCenterExpr}, calc(100% - 48px))`,
            }}
          >
            <div className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-mono font-bold tabular-nums whitespace-nowrap shadow-md">
              {formatVnd(BUDGET_STOPS[sliderIdx])}
            </div>
          </div>

          {/* Background Track */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-2 rounded-full bg-slate-200/95"
          />

          {/* Active Progress Fill aligned cleanly to the thumb center */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 h-2 rounded-full bg-orange-600"
            style={{
              width: thumbCenterExpr,
            }}
          />

          {/* Exact-Position Tick Marks on Track */}
          {SLIDER_MARKS.map((mark) => {
            const passed = sliderIdx >= mark.index;
            return (
              <span
                key={`tick-${mark.amount}`}
                aria-hidden="true"
                className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full transition-colors ${
                  passed ? 'bg-white/90' : 'bg-slate-400/70'
                }`}
                style={{ left: getThumbCenterCalc(mark.ratio) }}
              />
            );
          })}

          {/* Native Accessible Range Input */}
          <input
            id={`${id}-slider`}
            type="range"
            min={0}
            max={maxIndex}
            step={1}
            disabled={disabled}
            value={sliderIdx}
            onPointerDown={() => setIsDragging(true)}
            onPointerUp={(e) => {
              setIsDragging(false);
              const nextStop = BUDGET_STOPS[Number(e.currentTarget.value)] ?? MIN_BUDGET_VND;
              commitValue(nextStop);
            }}
            onPointerCancel={() => setIsDragging(false)}
            onFocus={() => setIsFocused(true)}
            onBlur={() => {
              setIsFocused(false);
              setIsDragging(false);
            }}
            onKeyUp={(e) => {
              if (
                e.key === 'ArrowLeft' ||
                e.key === 'ArrowRight' ||
                e.key === 'ArrowUp' ||
                e.key === 'ArrowDown' ||
                e.key === 'Home' ||
                e.key === 'End' ||
                e.key === 'PageUp' ||
                e.key === 'PageDown'
              ) {
                const nextStop = BUDGET_STOPS[Number(e.currentTarget.value)] ?? MIN_BUDGET_VND;
                commitValue(nextStop);
              }
            }}
            onChange={(e) => {
              const nextStop = BUDGET_STOPS[Number(e.target.value)] ?? MIN_BUDGET_VND;
              onChangeAmount(nextStop, nextStop.toLocaleString('vi-VN'));
            }}
            aria-label={label}
            aria-valuetext={formatVnd(BUDGET_STOPS[sliderIdx])}
            className="budget-range-slider relative z-10"
          />
        </div>

        {/* Scale Labels positioned at exact thumb-center coordinates */}
        <div className="relative h-5 select-none">
          {SLIDER_MARKS.map((mark, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === SLIDER_MARKS.length - 1;
            const isExactMatch = hasVisibleValue && sliderIdx === mark.index;

            return (
              <button
                key={`label-${mark.amount}`}
                type="button"
                disabled={disabled}
                onClick={() => commitValue(mark.amount)}
                style={
                  isFirst
                    ? { left: '0px' }
                    : isLast
                      ? { right: '0px' }
                      : { left: getThumbCenterCalc(mark.ratio) }
                }
                className={`absolute top-0 text-[11px] font-mono tabular-nums transition-colors disabled:cursor-not-allowed ${
                  !isFirst && !isLast ? '-translate-x-1/2' : ''
                } ${
                  isExactMatch
                    ? 'font-bold text-orange-600'
                    : 'font-medium text-slate-500 hover:text-slate-800'
                }`}
              >
                {mark.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Synchronized Numeric Input */}
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          disabled={disabled}
          value={rawInput}
          onChange={(e) => onChangeRawInput(formatNumberInput(e.target.value))}
          placeholder="Nhập số tiền (50.000 – 100.000.000)"
          aria-label="Nhập số tiền VND"
          className={`w-full min-h-[46px] pl-4 pr-14 py-2 rounded-xl border text-base font-mono font-bold tabular-nums text-slate-900 placeholder:text-slate-400 placeholder:font-sans placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:bg-slate-100 disabled:text-slate-500 ${
            error ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300 bg-white'
          }`}
        />
        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-mono font-semibold text-slate-500 pointer-events-none">
          VND
        </span>
      </div>

      {error && (
        <p className="text-xs font-medium text-rose-600" role="alert">
          {error}
        </p>
      )}

      {!disabled && (
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {QUICK_PRESETS.map((preset) => {
            const selected = !hideSelectedState && activeAmount === preset && hasVisibleValue;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => commitValue(preset)}
                className={`min-h-[38px] px-2 py-1 rounded-xl border text-xs font-mono font-semibold tabular-nums transition-colors whitespace-nowrap ${
                  selected
                    ? 'bg-orange-600 text-white border-orange-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-orange-300 hover:bg-orange-50/60'
                }`}
              >
                {formatShortPreset(preset)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
