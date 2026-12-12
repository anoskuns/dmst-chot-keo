import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, CalendarDays, Check, CheckSquare, Wallet, X } from 'lucide-react';

interface TripPlannerIntroModalProps {
  open: boolean;
  onEnable: () => void;
  onClose: () => void;
}

const SLIDE_MS = 2600;

const PLANNER_SLIDES = [
  { id: 'itinerary', label: 'Lịch trình', caption: 'Xếp lịch theo từng ngày' },
  { id: 'split', label: 'Chia tiền', caption: 'Ghi chi tiêu · Tự chia tiền' },
  { id: 'packing', label: 'Checklist', caption: 'Đánh dấu đồ cần mang' },
] as const;

export function TripPlannerIntroModal({
  open,
  onEnable,
  onClose,
}: TripPlannerIntroModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const [slideIdx, setSlideIdx] = useState(0);

  useEffect(() => {
    if (!open) return;
    setSlideIdx(0);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % PLANNER_SLIDES.length);
    }, SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [open, prefersReducedMotion]);

  if (!open) return null;

  const activeSlide = PLANNER_SLIDES[slideIdx];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="trip-planner-intro-title"
        className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Minimal Header with Clear Long-Trip Scope */}
        <div className="px-5 pt-4 pb-3 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2
                id="trip-planner-intro-title"
                className="text-base sm:text-lg font-extrabold text-slate-900 font-display"
              >
                Trip Planner
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                Đi xa · Nhiều ngày
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Dành cho chuyến đi xa hoặc cần lên lịch chi tiết. Đi ăn/cà phê gần không cần bật.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-8 h-8 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 inline-flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Clean Visual Short-GIF Preview Stage */}
        <div className="px-5">
          <div className="relative h-[210px] rounded-2xl bg-slate-50 border border-slate-200/80 overflow-hidden flex flex-col items-center justify-center p-4">
            {/* 3-segment Progress Track */}
            <div className="absolute inset-x-4 top-3 grid grid-cols-3 gap-1.5">
              {PLANNER_SLIDES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={s.label}
                  onClick={() => setSlideIdx(idx)}
                  className="h-1 rounded-full bg-slate-200 overflow-hidden"
                >
                  <motion.div
                    key={`${idx}-${slideIdx}`}
                    initial={{ width: idx < slideIdx ? '100%' : '0%' }}
                    animate={{
                      width: idx < slideIdx ? '100%' : idx === slideIdx ? '100%' : '0%',
                    }}
                    transition={{
                      duration: idx === slideIdx && !prefersReducedMotion ? SLIDE_MS / 1000 : 0.15,
                      ease: 'linear',
                    }}
                    className="h-full bg-orange-600 rounded-full"
                  />
                </button>
              ))}
            </div>

            <AnimatePresence mode="wait">
              {activeSlide.id === 'itinerary' && (
                <motion.div
                  key="tp-itinerary"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="w-full max-w-[270px] space-y-2 mt-1"
                >
                  {[
                    { time: '09:00', title: 'Cà phê sáng' },
                    { time: '12:00', title: 'Ăn trưa' },
                    { time: '18:30', title: 'BBQ tối' },
                  ].map((item, i) => (
                    <motion.div
                      key={item.time}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.16, duration: 0.2 }}
                      className="rounded-xl bg-white border border-slate-200 px-3 py-2 flex items-center gap-2.5 shadow-2xs"
                    >
                      <CalendarDays className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                      <span className="text-[11px] font-mono font-bold text-slate-500">
                        {item.time}
                      </span>
                      <span className="text-xs font-bold text-slate-900">{item.title}</span>
                    </motion.div>
                  ))}
                </motion.div>
              )}

              {activeSlide.id === 'split' && (
                <motion.div
                  key="tp-split"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="w-full max-w-[270px] space-y-2.5 mt-1"
                >
                  <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-2.5 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                      <Wallet className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Quỹ nhóm</span>
                    </span>
                    <span className="text-sm font-mono font-extrabold text-slate-900">
                      1.200.000 ₫
                    </span>
                  </div>

                  <motion.div
                    initial={{ opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.25 }}
                    className="rounded-xl bg-white border border-orange-200 px-3.5 py-2.5 flex items-center justify-between text-xs"
                  >
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                      <span>Minh</span>
                      <ArrowRight className="w-3.5 h-3.5 text-orange-600" />
                      <span>An</span>
                    </span>
                    <span className="font-mono font-extrabold text-orange-600">150.000 ₫</span>
                  </motion.div>
                </motion.div>
              )}

              {activeSlide.id === 'packing' && (
                <motion.div
                  key="tp-packing"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="w-full max-w-[250px] space-y-2 mt-1"
                >
                  {['CCCD / Giấy tờ', 'Sạc dự phòng', 'Áo khoác'].map((item, i) => (
                    <motion.div
                      key={item}
                      initial={{ opacity: 0.5 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: i * 0.22 }}
                      className="rounded-xl bg-white border border-slate-200 px-3 py-2 flex items-center gap-2.5"
                    >
                      <motion.span
                        initial={{ scale: 0.7, backgroundColor: '#f1f5f9' }}
                        animate={{ scale: 1, backgroundColor: '#059669' }}
                        transition={{ delay: 0.15 + i * 0.28 }}
                        className="w-5 h-5 rounded-md text-white inline-flex items-center justify-center shrink-0"
                      >
                        <Check className="w-3 h-3" strokeWidth={3} />
                      </motion.span>
                      <span className="text-xs font-semibold text-slate-800">{item}</span>
                    </motion.div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>

            <p className="absolute bottom-3 inset-x-4 text-center text-xs font-bold text-slate-700">
              {activeSlide.caption}
            </p>
          </div>
        </div>

        {/* 3 Compact Tabs + Actions */}
        <div className="p-5 pt-3.5 space-y-4">
          <div className="grid grid-cols-3 gap-1.5">
            {PLANNER_SLIDES.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSlideIdx(idx)}
                className={`h-8 rounded-xl text-xs font-semibold border transition-colors ${
                  idx === slideIdx
                    ? 'bg-orange-50 text-orange-700 border-orange-300'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition-colors"
            >
              Để sau
            </button>
            <button
              type="button"
              onClick={onEnable}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <CheckSquare className="w-4 h-4" />
              <span>Bật Trip Planner</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
