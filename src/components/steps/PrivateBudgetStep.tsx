import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Lock, ShieldCheck } from 'lucide-react';
import { MemberRecord, RoomData } from '../../types/room';
import {
  calculateBudgetSummary,
  formatVnd,
  parseVndInput,
} from '../../utils/calculations';
import {
  BudgetSliderInput,
  MAX_BUDGET_VND,
  MIN_BUDGET_VND,
} from '../BudgetSliderInput';

interface PrivateBudgetStepProps {
  room: RoomData;
  currentMember: MemberRecord;
  stepNumber: number;
  prevStepLabel?: string;
  nextStepLabel: string;
  onSaveBudget: (amountVnd: number) => void;
  onPrevStep?: () => void;
  onNextStep: () => void;
}

export function PrivateBudgetStep({
  room,
  currentMember,
  stepNumber,
  prevStepLabel,
  nextStepLabel,
  onSaveBudget,
  onPrevStep,
  onNextStep,
}: PrivateBudgetStepProps) {
  const isSamplePreFilled = Boolean(
    currentMember.isDemoSample &&
      currentMember.privateBudgetVnd !== null &&
      currentMember.privateBudgetVnd > 0
  );

  const [rawInput, setRawInput] = useState<string>(() =>
    !isSamplePreFilled && currentMember.privateBudgetVnd
      ? currentMember.privateBudgetVnd.toLocaleString('vi-VN')
      : ''
  );
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const saveTimerRef = useRef<number | null>(null);
  const pendingAmountRef = useRef<number | null>(null);
  const isLocalEditingRef = useRef(false);
  const prevMemberIdRef = useRef(currentMember.id);
  const onSaveBudgetRef = useRef(onSaveBudget);
  onSaveBudgetRef.current = onSaveBudget;

  useEffect(() => {
    const memberChanged = prevMemberIdRef.current !== currentMember.id;
    prevMemberIdRef.current = currentMember.id;

    // Never clobber local slider drag / manual typing when Firestore echoes back an older value
    if (!memberChanged && isLocalEditingRef.current) {
      return;
    }

    const sampleHidden = Boolean(
      currentMember.isDemoSample &&
        currentMember.privateBudgetVnd !== null &&
        currentMember.privateBudgetVnd > 0
    );
    setRawInput(
      !sampleHidden && currentMember.privateBudgetVnd
        ? currentMember.privateBudgetVnd.toLocaleString('vi-VN')
        : ''
    );
    setError('');
    setSavedNotice(false);
  }, [currentMember.id, currentMember.isDemoSample, currentMember.privateBudgetVnd]);

  // Flush any pending debounced slider value when leaving the Budget step
  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (pendingAmountRef.current !== null && !room.isLocked) {
        const toFlush = pendingAmountRef.current;
        pendingAmountRef.current = null;
        onSaveBudgetRef.current(toFlush);
      }
    };
  }, [room.isLocked]);

  const budgetSummary = useMemo(() => calculateBudgetSummary(room), [room]);

  const commitBudgetNow = (amount: number) => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingAmountRef.current = null;
    isLocalEditingRef.current = false;
    onSaveBudget(amount);
    setSavedNotice(true);
  };

  const scheduleDebouncedBudgetSave = (amount: number) => {
    pendingAmountRef.current = amount;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      const latest = pendingAmountRef.current;
      pendingAmountRef.current = null;
      isLocalEditingRef.current = false;
      if (latest !== null) {
        onSaveBudgetRef.current(latest);
        setSavedNotice(true);
      }
    }, 350);
  };

  const handleSave = (e?: FormEvent, goNext = false) => {
    if (e) e.preventDefault();
    if (room.isLocked) {
      if (goNext) onNextStep();
      return;
    }

    const parsed = parseVndInput(rawInput);
    if (!parsed || parsed < MIN_BUDGET_VND) {
      setError('Vui lòng chọn hoặc nhập mức ngân sách tối thiểu từ 50.000 ₫.');
      setSavedNotice(false);
      return;
    }
    if (parsed > MAX_BUDGET_VND) {
      setError('Mức ngân sách tối đa hỗ trợ là 100.000.000 ₫.');
      setSavedNotice(false);
      return;
    }

    setError('');
    commitBudgetNow(parsed);

    if (goNext) {
      onNextStep();
    }
  };

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="space-y-1">
        <p className="text-xs font-semibold text-orange-600">
          Bước {stepNumber} · Ngân sách của bạn · Dựa trên {budgetSummary.submittedCount}/
          {budgetSummary.totalMembers} phản hồi
        </p>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
          Ngân sách của bạn
        </h2>
      </div>

      {room.isLocked && (
        <div className="rounded-2xl bg-slate-100 border border-slate-200 p-3.5 flex items-center gap-2.5 text-sm text-slate-700">
          <Lock className="w-4 h-4 text-slate-600 shrink-0" />
          <span>Phòng đã khóa bình chọn.</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Private Budget Slider + Synchronized Input */}
        <form
          onSubmit={(e) => handleSave(e, false)}
          noValidate
          className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-5"
        >
          <BudgetSliderInput
            id="budget-vnd"
            label="Mức chi tối đa của bạn (VND/người)"
            valueVnd={currentMember.privateBudgetVnd}
            rawInput={rawInput}
            disabled={room.isLocked}
            hideSelectedState={isSamplePreFilled && !savedNotice && !rawInput}
            error={error}
            onChangeAmount={(amount, formatted) => {
              if (room.isLocked) return;
              isLocalEditingRef.current = true;
              setRawInput(formatted);
              setError('');
              setSavedNotice(false);
              scheduleDebouncedBudgetSave(amount);
            }}
            onCommitAmount={(amount, formatted) => {
              if (room.isLocked) return;
              setRawInput(formatted);
              setError('');
              commitBudgetNow(amount);
            }}
            onChangeRawInput={(formatted) => {
              isLocalEditingRef.current = true;
              setRawInput(formatted);
              setError('');
              setSavedNotice(false);
            }}
          />

          {isSamplePreFilled && !savedNotice && !error && (
            <p className="text-xs text-slate-500">
              Đã gửi mức riêng (đang ẩn). Kéo hoặc nhập số mới để thay đổi.
            </p>
          )}

          {savedNotice && currentMember.privateBudgetVnd && !error && (
            <p
              className="text-xs font-medium text-emerald-700 inline-flex items-center gap-1"
              role="status"
            >
              <Check className="w-3.5 h-3.5" />
              Đã lưu: {formatVnd(currentMember.privateBudgetVnd)}
            </p>
          )}

          {/* Privacy Guarantee Box */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            <p className="text-xs font-medium text-slate-700">
              Thành viên khác chỉ thấy mức đề xuất chung, không thấy mức riêng của bạn.
            </p>
          </div>

          {!room.isLocked && (
            <button
              type="submit"
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 active:scale-[0.98] transition-all"
            >
              Lưu mức ngân sách
            </button>
          )}
        </form>

        {/* Right: Aggregated Group Budget Result (Strictly NO individual amounts) */}
        <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-500">Ngưỡng đề xuất chung hiện tại</p>
            <p className="text-3xl sm:text-4xl font-mono font-extrabold text-slate-900 tabular-nums">
              {budgetSummary.submittedCount > 0 ? budgetSummary.displayText : 'Chưa có'}
            </p>
            <p className="text-sm text-slate-600">
              {budgetSummary.submittedCount > 0 ? 'mỗi người · ' : ''}
              Dựa trên{' '}
              <strong className="font-mono text-slate-900 tabular-nums">
                {budgetSummary.submittedCount}/{budgetSummary.totalMembers}
              </strong>{' '}
              phản hồi
            </p>
          </div>

          <div className="border-t border-slate-100 pt-3.5 text-xs text-slate-600">
            {budgetSummary.status === 'empty' && <p>Chưa có phản hồi ngân sách.</p>}
            {budgetSummary.status === 'partial' && (
              <p>
                Còn{' '}
                <strong className="text-slate-900 tabular-nums">
                  {budgetSummary.totalMembers - budgetSummary.submittedCount}
                </strong>{' '}
                người chưa gửi.
              </p>
            )}
            {budgetSummary.status === 'ready' && (
              <p className="text-emerald-800 font-medium">Đã đủ phản hồi của cả nhóm.</p>
            )}
          </div>
        </div>
      </div>

      {/* Step Navigation (Desktop only; Mobile uses fixed bottom app bar) */}
      <div className="hidden sm:flex sm:items-center justify-between gap-3 pt-1">
        {onPrevStep && prevStepLabel ? (
          <button
            type="button"
            onClick={onPrevStep}
            className="min-h-[48px] px-5 py-3 rounded-2xl bg-white border border-slate-300 text-slate-700 font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-slate-50 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại {prevStepLabel}</span>
          </button>
        ) : (
          <div />
        )}

        <button
          type="button"
          onClick={() => {
            if (!room.isLocked && rawInput.trim()) {
              handleSave(undefined, true);
            } else {
              onNextStep();
            }
          }}
          className="min-h-[48px] px-6 py-3 rounded-2xl bg-orange-600 text-white font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2 hover:bg-orange-700 active:scale-[0.98] transition-all whitespace-nowrap"
        >
          <span>Tiếp tục: {nextStepLabel}</span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </section>
  );
}
