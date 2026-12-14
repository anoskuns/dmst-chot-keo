import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
  Send,
  Star,
  X,
} from 'lucide-react';
import {
  COMPLETED_FLOW_OPTIONS,
  detectDeviceContext,
  DEVICE_CONTEXT_OPTIONS,
  EXPERIENCE_MODE_OPTIONS,
  FeedbackCompletedFlow,
  FeedbackDeviceContext,
  FeedbackExperienceMode,
  FeedbackFrictionPoint,
  FeedbackWouldReuse,
  FRICTION_POINT_OPTIONS,
  submitBetaFeedback,
  WOULD_REUSE_OPTIONS,
} from '../services/feedbackService';

interface BetaFeedbackModalProps {
  open: boolean;
  onClose: () => void;
  defaultExperienceMode?: FeedbackExperienceMode;
  pageContext: string;
  roomCode?: string | null;
  userUid?: string | null;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Rất khó dùng',
  2: 'Còn lỗi / chậm',
  3: 'Tạm ổn',
  4: 'Khá mượt',
  5: 'Rất thích',
};

function QuestionHeader({
  num,
  title,
  required = false,
  hint,
}: {
  num: number;
  title: string;
  required?: boolean;
  hint?: string;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <span
        aria-hidden="true"
        className="w-6 h-6 rounded-full bg-orange-50 border border-orange-200 text-orange-700 text-xs font-bold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums"
      >
        {num}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-bold text-slate-900 leading-snug">
          {title}
          {required && <span className="text-rose-600 ml-1">*</span>}
        </p>
        {hint && <p className="text-xs font-normal text-slate-500 mt-0.5">{hint}</p>}
      </div>
    </div>
  );
}

function RadioOptionRow({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border text-left flex items-center gap-3 transition-colors active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
        selected
          ? 'bg-orange-50/90 border-orange-400 text-orange-950'
          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
      }`}
    >
      <span
        aria-hidden="true"
        className={`w-[18px] h-[18px] rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
          selected ? 'border-orange-600 bg-orange-600' : 'border-slate-300 bg-white'
        }`}
      >
        {selected && <span className="w-2 h-2 rounded-full bg-white" />}
      </span>
      <span
        className={`text-sm leading-snug ${
          selected ? 'font-semibold text-orange-950' : 'font-normal text-slate-800'
        }`}
      >
        {label}
      </span>
    </button>
  );
}

function CheckboxOptionRow({
  label,
  selected,
  isPositive = false,
  onClick,
}: {
  label: string;
  selected: boolean;
  isPositive?: boolean;
  onClick: () => void;
}) {
  const activeBoxClass = isPositive
    ? 'border-emerald-600 bg-emerald-600'
    : 'border-orange-600 bg-orange-600';
  const activeRowClass = isPositive
    ? 'bg-emerald-50/90 border-emerald-400 text-emerald-950'
    : 'bg-orange-50/90 border-orange-400 text-orange-950';

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={selected}
      onClick={onClick}
      className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border text-left flex items-center gap-3 transition-colors active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
        selected
          ? activeRowClass
          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
      }`}
    >
      <span
        aria-hidden="true"
        className={`w-[18px] h-[18px] rounded-[5px] border-2 flex items-center justify-center shrink-0 transition-colors ${
          selected ? activeBoxClass : 'border-slate-300 bg-white'
        }`}
      >
        {selected && <Check className="w-3 h-3 text-white stroke-[3]" />}
      </span>
      <span
        className={`text-sm leading-snug ${
          selected
            ? isPositive
              ? 'font-semibold text-emerald-950'
              : 'font-semibold text-orange-950'
            : 'font-normal text-slate-800'
        }`}
      >
        {label}
      </span>
    </button>
  );
}

export function BetaFeedbackModal({
  open,
  onClose,
  defaultExperienceMode = 'browsing',
  pageContext,
  roomCode = null,
  userUid = null,
}: BetaFeedbackModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [experienceMode, setExperienceMode] =
    useState<FeedbackExperienceMode>(defaultExperienceMode);
  const [deviceContext, setDeviceContext] = useState<FeedbackDeviceContext>(() =>
    detectDeviceContext()
  );
  const [completedFlow, setCompletedFlow] = useState<FeedbackCompletedFlow | null>(null);
  const [rating, setRating] = useState<number>(0);
  const [frictionPoints, setFrictionPoints] = useState<FeedbackFrictionPoint[]>([]);
  const [wouldReuse, setWouldReuse] = useState<FeedbackWouldReuse | null>(null);
  const [suggestion, setSuggestion] = useState('');
  const [contactInfo, setContactInfo] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [closingInSec, setClosingInSec] = useState(3);

  const prevOpenRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef<HTMLDivElement | null>(null);
  const ratingRef = useRef<HTMLDivElement | null>(null);
  const reuseRef = useRef<HTMLDivElement | null>(null);

  // Reset form strictly on closed -> open transition (never during active session or after submit)
  useEffect(() => {
    const wasOpen = prevOpenRef.current;
    prevOpenRef.current = open;
    if (!open || wasOpen) return;

    setStep(1);
    setExperienceMode(defaultExperienceMode);
    setDeviceContext(detectDeviceContext());
    setCompletedFlow(null);
    setFrictionPoints([]);
    setRating(0);
    setWouldReuse(null);
    setSuggestion('');
    setErrorMsg('');
    setSubmitted(false);
    setClosingInSec(3);
  }, [open, defaultExperienceMode]);

  // Close on Escape without causing form resets on parent re-renders
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  // After showing the Thank-You screen, auto-close smoothly after ~2.5s
  useEffect(() => {
    if (!open || !submitted) return;
    setClosingInSec(3);
    const tick1 = window.setTimeout(() => setClosingInSec(2), 850);
    const tick2 = window.setTimeout(() => setClosingInSec(1), 1700);
    const autoClose = window.setTimeout(() => {
      onCloseRef.current();
    }, 2500);
    return () => {
      window.clearTimeout(tick1);
      window.clearTimeout(tick2);
      window.clearTimeout(autoClose);
    };
  }, [open, submitted]);

  if (!open) return null;

  const scrollBodyTop = () => {
    window.requestAnimationFrame(() => {
      scrollBodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    });
  };

  const handleGoStep2 = () => {
    setErrorMsg('');
    if (!completedFlow) {
      setErrorMsg('Bạn chọn giúp câu 3 trước khi qua bước tiếp theo nhé.');
      completedRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (rating < 1 || rating > 5) {
      setErrorMsg('Bạn chấm giúp số sao ở câu 4 nhé.');
      ratingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setStep(2);
    scrollBodyTop();
  };

  const toggleFriction = (val: FeedbackFrictionPoint) => {
    setFrictionPoints((prev) => {
      if (val === 'none') {
        return prev.includes('none') ? [] : ['none'];
      }
      const withoutNone = prev.filter((item) => item !== 'none');
      return withoutNone.includes(val)
        ? withoutNone.filter((item) => item !== val)
        : [...withoutNone, val];
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      handleGoStep2();
      return;
    }

    setErrorMsg('');
    if (!completedFlow || rating < 1 || rating > 5) {
      setStep(1);
      setErrorMsg('Vui lòng hoàn thành bước 1 trước khi gửi.');
      return;
    }
    if (!wouldReuse) {
      setErrorMsg('Bạn chọn giúp câu 6 trước khi gửi nhé.');
      reuseRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    setSubmitting(true);
    try {
      await submitBetaFeedback({
        experience_mode: experienceMode,
        device_context: deviceContext,
        completed_flow: completedFlow,
        friction_points: frictionPoints,
        rating,
        would_reuse: wouldReuse,
        suggestion,
        contact_info: contactInfo,
        page_context: pageContext,
        room_code: roomCode,
        user_uid: userUid,
      });
      setSubmitted(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Không thể gửi góp ý lúc này. Vui lòng thử lại.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 font-sans"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="beta-feedback-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col bg-slate-50 rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl overflow-hidden pb-safe"
      >
        {/* Clean Sticky Header with 2-Step Progress Bar */}
        <div className="px-5 pt-3.5 pb-4 bg-white border-b border-slate-200/80 shrink-0 space-y-3">
          <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto sm:hidden" />

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="beta-feedback-title"
                className="text-lg font-bold text-slate-900 leading-snug font-sans"
              >
                Góp ý trải nghiệm Chốt Kèo
              </h2>
              <p className="text-xs font-normal text-slate-500 mt-0.5">
                {submitted
                  ? 'Đã ghi nhận phản hồi của bạn'
                  : step === 1
                    ? 'Bước 1 / 2 · Trải nghiệm chung (khoảng 20 giây)'
                    : 'Bước 2 / 2 · Điểm cần cải thiện (khoảng 25 giây)'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng khảo sát"
              className="w-9 h-9 -mr-1 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 inline-flex items-center justify-center shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {!submitted && (
            <div className="grid grid-cols-2 gap-2" aria-hidden="true">
              <div className="h-1.5 rounded-full bg-orange-600 transition-colors" />
              <div
                className={`h-1.5 rounded-full transition-colors ${
                  step === 2 ? 'bg-orange-600' : 'bg-slate-200'
                }`}
              />
            </div>
          )}
        </div>

        {submitted ? (
          <div className="p-6 sm:p-8 bg-white text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg font-bold text-slate-900 font-sans">
                Cảm ơn bạn đã góp ý!
              </h3>
              <p className="text-sm font-normal text-slate-600 max-w-sm mx-auto leading-relaxed">
                Phản hồi của bạn đã được lưu lại. Tụi mình sẽ đọc kỹ và cải thiện Chốt Kèo ngay
                trong bản cập nhật sắp tới.
              </p>
              <p className="text-xs font-medium text-slate-400 pt-1 tabular-nums">
                Tự động đóng sau {closingInSec} giây...
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto min-h-[46px] px-7 py-2.5 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold transition-colors"
            >
              Đóng ngay
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
            {/* Airy Card-Separated Scroll Body */}
            <div
              ref={scrollBodyRef}
              className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5"
            >
              {step === 1 ? (
                <>
                  {/* Q1: Experience Mode */}
                  <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3">
                    <QuestionHeader
                      num={1}
                      title="Bạn vừa trải nghiệm Chốt Kèo theo cách nào?"
                      required
                    />
                    <div role="radiogroup" className="space-y-2">
                      {EXPERIENCE_MODE_OPTIONS.map((opt) => (
                        <RadioOptionRow
                          key={opt.value}
                          label={opt.label}
                          selected={experienceMode === opt.value}
                          onClick={() => setExperienceMode(opt.value)}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Q2: Device Context */}
                  <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3">
                    <QuestionHeader
                      num={2}
                      title="Bạn mở web trên thiết bị nào?"
                      required
                    />
                    <div role="radiogroup" className="space-y-2">
                      {DEVICE_CONTEXT_OPTIONS.map((opt) => (
                        <RadioOptionRow
                          key={opt.value}
                          label={opt.label}
                          selected={deviceContext === opt.value}
                          onClick={() => setDeviceContext(opt.value)}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Q3: Completed Flow */}
                  <div
                    ref={completedRef}
                    className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3 scroll-mt-4"
                  >
                    <QuestionHeader
                      num={3}
                      title="Bạn hoặc nhóm có đi trọn tới bước chốt quán không?"
                      required
                    />
                    <div role="radiogroup" className="space-y-2">
                      {COMPLETED_FLOW_OPTIONS.map((opt) => (
                        <RadioOptionRow
                          key={opt.value}
                          label={opt.label}
                          selected={completedFlow === opt.value}
                          onClick={() => {
                            setCompletedFlow(opt.value);
                            setErrorMsg('');
                          }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Q4: Overall Satisfaction Rating 1-5 */}
                  <div
                    ref={ratingRef}
                    className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3 scroll-mt-4"
                  >
                    <QuestionHeader
                      num={4}
                      title="Mức độ hài lòng tổng thể khi thao tác?"
                      required
                    />
                    <div className="grid grid-cols-5 gap-2">
                      {[1, 2, 3, 4, 5].map((star) => {
                        const active = star <= rating;
                        return (
                          <button
                            key={star}
                            type="button"
                            onClick={() => {
                              setRating(star);
                              setErrorMsg('');
                            }}
                            aria-label={`${star} sao — ${RATING_LABELS[star]}`}
                            className={`min-h-[54px] rounded-xl border flex flex-col items-center justify-center gap-1 transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                              active
                                ? 'bg-amber-50 border-amber-400 text-amber-600'
                                : 'bg-white border-slate-200 text-slate-300 hover:border-slate-300 hover:text-amber-400'
                            }`}
                          >
                            <Star
                              className={`w-5 h-5 ${
                                active ? 'fill-amber-400 text-amber-500' : ''
                              }`}
                            />
                            <span
                              className={`text-xs font-medium tabular-nums ${
                                active ? 'font-bold text-amber-800' : 'text-slate-400'
                              }`}
                            >
                              {star}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <p
                      className={`text-xs ${
                        rating > 0 ? 'font-semibold text-amber-700' : 'text-slate-400'
                      }`}
                    >
                      {rating > 0
                        ? `${rating}/5 sao — ${RATING_LABELS[rating]}`
                        : 'Chạm số sao để đánh giá từ 1 (rất khó dùng) đến 5 (rất thích)'}
                    </p>
                  </div>
                </>
              ) : (
                <>
                  {/* Q5: Friction Points (Multi-select Checkbox List) */}
                  <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3">
                    <QuestionHeader
                      num={5}
                      title="Bước nào khiến bạn thấy khó hiểu, chậm hoặc bất tiện?"
                      hint="Có thể chọn nhiều mục (hoặc bỏ qua nếu không có)"
                    />
                    <div className="space-y-2">
                      {FRICTION_POINT_OPTIONS.map((opt) => (
                        <CheckboxOptionRow
                          key={opt.value}
                          label={opt.label}
                          selected={frictionPoints.includes(opt.value)}
                          isPositive={opt.value === 'none'}
                          onClick={() => toggleFriction(opt.value)}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Q6: Would Reuse */}
                  <div
                    ref={reuseRef}
                    className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3 scroll-mt-4"
                  >
                    <QuestionHeader
                      num={6}
                      title="Lần tới rủ hội bạn đi chơi, bạn có muốn gửi link Chốt Kèo dùng lại không?"
                      required
                    />
                    <div role="radiogroup" className="space-y-2">
                      {WOULD_REUSE_OPTIONS.map((opt) => (
                        <RadioOptionRow
                          key={opt.value}
                          label={opt.label}
                          selected={wouldReuse === opt.value}
                          onClick={() => {
                            setWouldReuse(opt.value);
                            setErrorMsg('');
                          }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Q7: Open Suggestion + Optional Contact */}
                  <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3.5">
                    <QuestionHeader
                      num={7}
                      title="Nếu được sửa hoặc thêm đúng 1 điểm, bạn muốn tụi mình làm gì?"
                      hint="Không bắt buộc — viết ngắn 1–2 câu cũng rất quý"
                    />
                    <textarea
                      id="fb-suggestion"
                      rows={3}
                      maxLength={1000}
                      value={suggestion}
                      onChange={(e) => setSuggestion(e.target.value)}
                      placeholder="VD: Thêm nhiều quán ở Thủ Đức hơn, nút tạo phòng dễ nhìn hơn..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-normal text-slate-900 placeholder:text-slate-400 leading-relaxed focus:outline-none focus:ring-2 focus:ring-orange-500 resize-none"
                    />

                    <div className="space-y-1.5 pt-1 border-t border-slate-100">
                      <label
                        htmlFor="fb-contact"
                        className="block text-xs font-medium text-slate-600"
                      >
                        Email hoặc Zalo (tùy chọn — để nhận thông báo khi tụi mình cập nhật)
                      </label>
                      <input
                        id="fb-contact"
                        type="text"
                        maxLength={160}
                        value={contactInfo}
                        onChange={(e) => setContactInfo(e.target.value)}
                        placeholder="email@gmail.com hoặc SĐT Zalo..."
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Sticky Thumb-Zone Footer */}
            <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200/80 bg-white space-y-2.5 shrink-0">
              {errorMsg && (
                <p role="alert" className="text-xs font-medium text-rose-600">
                  {errorMsg}
                </p>
              )}

              {step === 1 ? (
                <button
                  type="button"
                  onClick={handleGoStep2}
                  className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.99]"
                >
                  <span>Tiếp tục (Bước 2/2)</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setErrorMsg('');
                      setStep(1);
                      scrollBodyTop();
                    }}
                    className="min-h-[48px] px-4 py-3 rounded-2xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Quay lại</span>
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 min-h-[48px] px-5 py-3 rounded-2xl bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.99]"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Đang gửi...</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>Gửi góp ý</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
