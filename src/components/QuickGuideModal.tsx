import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  CalendarDays,
  Check,
  Heart,
  Link2,
  MapPin,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';

export const QUICK_GUIDE_SEEN_KEY = 'chotkeo_quick_guide_seen_v2_guest';

export function getQuickGuideSeenKey(uid?: string | null): string {
  return uid ? `chotkeo_quick_guide_seen_v2_uid_${uid}` : QUICK_GUIDE_SEEN_KEY;
}

interface QuickGuideModalProps {
  open: boolean;
  onClose: () => void;
}

const FRAME_DURATION_MS = 2800;

const GUIDE_FRAMES = [
  {
    id: 'create',
    shortLabel: '1. Tạo phòng',
    headline: 'Tạo phòng · Tùy bật/tắt tính năng',
    surfaceClass: 'from-orange-50 via-amber-50/70 to-white border-orange-100',
    accentDot: 'bg-orange-600',
  },
  {
    id: 'schedule',
    shortLabel: '2. Giờ & Giá',
    headline: 'Chọn giờ rảnh & Ngân sách của bạn',
    surfaceClass: 'from-emerald-50 via-teal-50/60 to-white border-emerald-100',
    accentDot: 'bg-emerald-600',
  },
  {
    id: 'swipe',
    shortLabel: '3. Quẹt quán',
    headline: 'Quẹt phải quán thích · Quẹt trái bỏ qua',
    surfaceClass: 'from-slate-900 via-slate-900 to-slate-800 border-slate-800',
    accentDot: 'bg-orange-500',
  },
  {
    id: 'result',
    shortLabel: '4. Chốt kèo',
    headline: 'Tự tổng hợp giờ, giá & quán Top 1',
    surfaceClass: 'from-sky-50 via-indigo-50/60 to-white border-sky-100',
    accentDot: 'bg-sky-600',
  },
] as const;

export function QuickGuideModal({ open, onClose }: QuickGuideModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const [frameIdx, setFrameIdx] = useState(0);

  useEffect(() => {
    if (!open) return;
    setFrameIdx(0);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % GUIDE_FRAMES.length);
    }, FRAME_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [open, prefersReducedMotion]);

  if (!open) return null;

  const activeFrame = GUIDE_FRAMES[frameIdx];
  const isDarkStage = activeFrame.id === 'swipe';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-guide-title"
        className="w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-white rounded-3xl border border-slate-200 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Compact Header */}
        <div className="px-5 pt-4 pb-3 flex items-center justify-between gap-3">
          <h2
            id="quick-guide-title"
            className="text-base sm:text-lg font-extrabold text-slate-900 font-display"
          >
            Cách Chốt Kèo nhanh
          </h2>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hướng dẫn"
            className="w-9 h-9 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 inline-flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Fast-GIF Animated Infographic Stage */}
        <div className="px-5">
          <div
            className={`relative h-[235px] sm:h-[250px] rounded-2xl border bg-gradient-to-br overflow-hidden flex flex-col items-center justify-center p-5 transition-colors duration-300 ${activeFrame.surfaceClass}`}
          >
            {/* Segmented Story-style Auto Progress Bar */}
            <div className="absolute inset-x-4 top-3 grid grid-cols-4 gap-1.5">
              {GUIDE_FRAMES.map((frame, idx) => (
                <button
                  key={frame.id}
                  type="button"
                  aria-label={frame.shortLabel}
                  onClick={() => setFrameIdx(idx)}
                  className={`h-1.5 rounded-full overflow-hidden ${
                    isDarkStage ? 'bg-white/20' : 'bg-slate-900/10'
                  }`}
                >
                  <motion.div
                    key={`${idx}-${frameIdx}`}
                    initial={{ width: idx < frameIdx ? '100%' : '0%' }}
                    animate={{
                      width: idx < frameIdx ? '100%' : idx === frameIdx ? '100%' : '0%',
                    }}
                    transition={{
                      duration:
                        idx === frameIdx && !prefersReducedMotion
                          ? FRAME_DURATION_MS / 1000
                          : 0.15,
                      ease: 'linear',
                    }}
                    className={`h-full rounded-full ${
                      isDarkStage ? 'bg-orange-400' : 'bg-orange-600'
                    }`}
                  />
                </button>
              ))}
            </div>

            <AnimatePresence mode="wait">
              {/* FRAME 1: Create Room + Toggle Features On/Off + Share Link */}
              {activeFrame.id === 'create' && (
                <motion.div
                  key="frame-create"
                  initial={{ opacity: 0, y: 12, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.96 }}
                  transition={{ duration: 0.25 }}
                  className="w-full max-w-[310px] flex flex-col items-center gap-2.5 mt-1"
                >
                  {/* Animated Feature Switches Card */}
                  <div className="w-full rounded-2xl bg-white border border-slate-200 shadow-xs p-3 space-y-2">
                    {[
                      { label: 'Giờ rảnh', on: true, animateToggle: false },
                      { label: 'Ngân sách của bạn', on: true, animateToggle: true },
                      { label: 'Quẹt địa điểm', on: true, animateToggle: false },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800"
                      >
                        <span>{row.label}</span>
                        <motion.span
                          animate={
                            row.animateToggle && !prefersReducedMotion
                              ? { backgroundColor: ['#ea580c', '#cbd5e1', '#ea580c'] }
                              : undefined
                          }
                          transition={{ duration: 2.2, repeat: Infinity }}
                          className="w-8 h-4.5 rounded-full bg-orange-600 p-0.5 flex items-center"
                        >
                          <motion.span
                            animate={
                              row.animateToggle && !prefersReducedMotion
                                ? { x: [14, 0, 14] }
                                : { x: 14 }
                            }
                            transition={{ duration: 2.2, repeat: Infinity }}
                            className="w-3.5 h-3.5 rounded-full bg-white shadow-2xs"
                          />
                        </motion.span>
                      </div>
                    ))}
                  </div>

                  {/* Compact Share Link Pill */}
                  <div className="w-full rounded-xl bg-white border border-orange-200 px-3 py-2 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-orange-600 truncate">
                      <Link2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Gửi link phòng cho nhóm</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-bold shrink-0">
                      Copy
                    </span>
                  </div>
                </motion.div>
              )}

              {/* FRAME 2: Pick Free Time + Your Budget */}
              {activeFrame.id === 'schedule' && (
                <motion.div
                  key="frame-schedule"
                  initial={{ opacity: 0, y: 12, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.96 }}
                  transition={{ duration: 0.28 }}
                  className="w-full max-w-[320px] grid grid-cols-2 gap-3 mt-2"
                >
                  {/* Mini Heatmap */}
                  <div className="rounded-2xl bg-white border border-emerald-200 shadow-sm p-3 space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800">
                      <CalendarDays className="w-3.5 h-3.5 text-orange-600" />
                      <span>Chạm giờ rảnh</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[0, 1, 2, 3, 4, 5].map((cell) => {
                        const lit = cell === 1 || cell === 4 || cell === 5;
                        return (
                          <motion.div
                            key={cell}
                            initial={{ scale: 0.85, opacity: 0.5 }}
                            animate={
                              lit
                                ? {
                                    scale: [1, 1.08, 1],
                                    opacity: 1,
                                    backgroundColor: '#059669',
                                    color: '#ffffff',
                                  }
                                : { scale: 1, opacity: 1 }
                            }
                            transition={{ delay: lit ? 0.2 + cell * 0.14 : 0, duration: 0.4 }}
                            className="h-8 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center text-[10px] font-mono font-bold text-slate-400"
                          >
                            {lit ? '4/4' : '1/4'}
                          </motion.div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Mini Budget Slider */}
                  <div className="rounded-2xl bg-white border border-emerald-200 shadow-sm p-3 flex flex-col justify-between">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800">
                      <Wallet className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Ngân sách bạn</span>
                    </div>
                    <div className="space-y-2 my-1">
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <motion.div
                          initial={{ width: '20%' }}
                          animate={{ width: '68%' }}
                          transition={{ duration: 1.1, ease: 'easeOut' }}
                          className="h-full rounded-full bg-emerald-600"
                        />
                      </div>
                      <p className="text-xs font-mono font-extrabold text-slate-900">200.000 ₫</p>
                    </div>
                    <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                      <ShieldCheck className="w-3 h-3 shrink-0" />
                      <span>Ẩn với người khác</span>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* FRAME 3: Swipe Places */}
              {activeFrame.id === 'swipe' && (
                <motion.div
                  key="frame-swipe"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.28 }}
                  className="relative w-full max-w-[260px] flex items-center justify-center mt-2"
                >
                  {/* Back card */}
                  <div className="absolute w-[170px] h-[145px] rounded-2xl bg-slate-700/70 border border-white/10 -rotate-6 translate-y-2" />

                  {/* Swiping Front Card */}
                  <motion.div
                    initial={{ x: 0, rotate: 0 }}
                    animate={
                      prefersReducedMotion
                        ? undefined
                        : { x: [0, -14, 24, 18], rotate: [0, -4, 8, 6] }
                    }
                    transition={{ duration: 2.1, repeat: Infinity, repeatType: 'mirror' }}
                    className="relative z-10 w-[185px] h-[152px] rounded-2xl bg-gradient-to-br from-orange-500 to-rose-600 border border-white/25 shadow-xl p-3.5 flex flex-col justify-between text-white"
                  >
                    <motion.span
                      initial={{ opacity: 0, scale: 0.7 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: 0.45 }}
                      className="self-start -rotate-6 px-2.5 py-1 rounded-xl bg-emerald-500 border border-white text-[11px] font-extrabold inline-flex items-center gap-1 shadow-md"
                    >
                      <Heart className="w-3 h-3 fill-white" />
                      <span>THÍCH</span>
                    </motion.span>
                    <div>
                      <p className="text-sm font-extrabold leading-tight">Quán cà phê Rooftop</p>
                      <p className="text-[11px] text-white/85 inline-flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3" />
                        <span>Quận 1 · 50k–120k</span>
                      </p>
                    </div>
                  </motion.div>
                </motion.div>
              )}

              {/* FRAME 4: Instant Consensus Result */}
              {activeFrame.id === 'result' && (
                <motion.div
                  key="frame-result"
                  initial={{ opacity: 0, y: 12, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.96 }}
                  transition={{ duration: 0.28 }}
                  className="w-full max-w-[310px] rounded-2xl bg-white border border-sky-200 shadow-md p-4 space-y-2.5 mt-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700">
                      <span className="w-5 h-5 rounded-full bg-emerald-100 inline-flex items-center justify-center">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                      <span>ĐÃ CHỐT KÈO!</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-slate-500">
                      <Users className="w-3.5 h-3.5" />
                      <span>4/4</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-orange-50 px-2 py-2">
                      <p className="text-[10px] font-semibold text-orange-700">Giờ đẹp</p>
                      <p className="text-xs font-extrabold text-slate-900 mt-0.5">Tối T7</p>
                    </div>
                    <div className="rounded-xl bg-emerald-50 px-2 py-2">
                      <p className="text-[10px] font-semibold text-emerald-700">Ngưỡng giá</p>
                      <p className="text-xs font-extrabold text-slate-900 mt-0.5">150k</p>
                    </div>
                    <div className="rounded-xl bg-sky-50 px-2 py-2">
                      <p className="text-[10px] font-semibold text-sky-700">Top 1</p>
                      <p className="text-xs font-extrabold text-slate-900 mt-0.5 truncate">
                        Rooftop
                      </p>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Minimal Bottom Caption Inside Stage */}
            <p
              className={`absolute bottom-3 inset-x-4 text-center text-xs sm:text-sm font-extrabold tracking-tight ${
                isDarkStage ? 'text-white' : 'text-slate-900'
              }`}
            >
              {activeFrame.headline}
            </p>
          </div>
        </div>

        {/* Interactive 4-Step Selector + Action */}
        <div className="p-5 pt-4 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {GUIDE_FRAMES.map((frame, idx) => {
              const active = idx === frameIdx;
              return (
                <button
                  key={frame.id}
                  type="button"
                  onClick={() => setFrameIdx(idx)}
                  className={`h-9 px-2 rounded-xl text-[11px] font-bold transition-all whitespace-nowrap border ${
                    active
                      ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {frame.shortLabel}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[46px] px-5 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition-colors"
          >
            Hiểu rồi, bắt đầu ngay
          </button>
        </div>
      </div>
    </div>
  );
}
