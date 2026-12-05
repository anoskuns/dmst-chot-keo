import { formatNumberInput, formatVnd, parseVndInput } from '../utils/calculations';

export const MIN_BUDGET_VND = 50_000;
export const MAX_BUDGET_VND = 100_000_000;

const BUDGET_STOPS: number[] = [
  50_000, 100_000, 150_000, 200_000, 250_000, 300_000, 350_000, 400_000, 450_000, 500_000,
  600_000, 700_000, 800_000, 900_000, 1_000_000,
  1_250_000, 1_500_000, 2_000_000, 2_500_000, 3_000_000, 4_000_000, 5_000_000,
  6_000_000, 7_000_000, 8_000_000, 9_000_000, 10_000_000,
  12_000_000, 15_000_000, 20_000_000, 25_000_000, 30_000_000,
  40_000_000, 50_000_000, 60_000_000, 70_000_000, 80_000_000, 90_000_000, 100_000_000,
];

const QUICK_PRESETS = [100_000, 200_000, 500_000, 1_000_000, 5_000_000, 20_000_000];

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

interface BudgetSliderInputProps {
  id: string;
  label: string;
  valueVnd: number | null;
  rawInput: string;
  disabled?: boolean;
  hideSelectedState?: boolean;
  error?: string;
  onChangeAmount: (nextAmountVnd: number, formattedText: string) => void;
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
  onChangeRawInput,
}: BudgetSliderInputProps) {
  const parsedFromInput = parseVndInput(rawInput);
  const activeAmount =
    parsedFromInput >= MIN_BUDGET_VND
      ? Math.min(MAX_BUDGET_VND, parsedFromInput)
      : !hideSelectedState && valueVnd && valueVnd >= MIN_BUDGET_VND
        ? Math.min(MAX_BUDGET_VND, valueVnd)
        : 200_000;

  const sliderIdx = amountToSliderIndex(activeAmount);
  const progressPct = Math.round((sliderIdx / (BUDGET_STOPS.length - 1)) * 100);
  const hasVisibleValue = parsedFromInput > 0 || (!hideSelectedState && valueVnd !== null);

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label htmlFor={`${id}-slider`} className="text-sm font-semibold text-slate-900">
          {label}
        </label>
        <span className="text-xl sm:text-2xl font-mono font-extrabold text-orange-600 tabular-nums">
          {hasVisibleValue ? formatVnd(parsedFromInput || activeAmount) : '—'}
        </span>
      </div>

      {/* Range Slider (50.000 ₫ -> 100.000.000 ₫) */}
      <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
        <div className="relative flex items-center min-h-[34px]">
          <input
            id={`${id}-slider`}
            type="range"
            min={0}
            max={BUDGET_STOPS.length - 1}
            step={1}
            disabled={disabled}
            value={sliderIdx}
            onChange={(e) => {
              const nextStop = BUDGET_STOPS[Number(e.target.value)] ?? MIN_BUDGET_VND;
              onChangeAmount(nextStop, nextStop.toLocaleString('vi-VN'));
            }}
            aria-label={label}
            aria-valuetext={formatVnd(BUDGET_STOPS[sliderIdx])}
            className="w-full h-2.5 rounded-full appearance-none cursor-pointer accent-orange-600 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
            style={{
              background: `linear-gradient(to right, #ea580c 0%, #ea580c ${progressPct}%, #cbd5e1 ${progressPct}%, #cbd5e1 100%)`,
            }}
          />
        </div>

        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 tabular-nums">
          <span>50k</span>
          <span>500k</span>
          <span>5tr</span>
          <span>100tr</span>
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
                onClick={() => onChangeAmount(preset, preset.toLocaleString('vi-VN'))}
                className={`min-h-[38px] px-2 py-1 rounded-xl border text-xs font-mono font-semibold tabular-nums transition-all whitespace-nowrap ${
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
