import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, MapPin, SlidersHorizontal, Users, Utensils, X } from 'lucide-react';
import { SelectionMode } from '../types/room';

interface SelectionModeIntroModalProps {
  open: boolean;
  initialMode: SelectionMode;
  onSelectMode: (mode: SelectionMode) => void;
  onClose: () => void;
}

const SLIDE_MS = 2800;

const MODE_TABS: Array<{ id: SelectionMode; label: string; badge: string }> = [
  { id: 'preset', label: 'Chủ phòng chọn sẵn', badge: 'Nhanh gọn' },
  { id: 'group_vote', label: 'Cả nhóm cùng chốt', badge: 'Bình chọn chung' },
];

export function SelectionModeIntroModal({
  open,
  initialMode,
  onSelectMode,
  onClose,
}: SelectionModeIntroModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const [activeMode, setActiveMode] = useState<SelectionMode>(initialMode);
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (!open) return;
    setActiveMode(initialMode);
    setStepIdx(0);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, initialMode, onClose]);

  useEffect(() => {
    setStepIdx(0);
  }, [activeMode]);

  useEffect(() => {
    if (!open || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      setStepIdx((prev) => (prev + 1) % 3);
    }, SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [open, activeMode, prefersReducedMotion]);

  if (!open) return null;

  const isGroupVote = activeMode === 'group_vote';
  const captions = isGroupVote
    ? [
        'Tạo phòng nhanh · Chưa cần chốt quán ngay',
        'Cả nhóm cùng vote Khu vực & Món ăn',
        'Tự gom top lựa chọn · Vào quẹt quán',
      ]
    : [
        'Chủ phòng chọn sẵn Khu vực (tối đa 2)',
        'Chọn đúng nhóm món (vd: Lẩu, Cà phê)',
        'Vào phòng là có sẵn quán để quẹt ngay',
      ];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="selection-mode-intro-title"
        className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 pt-4 pb-3 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2
                id="selection-mode-intro-title"
                className="text-base sm:text-lg font-extrabold text-slate-900 font-display"
              >
                {isGroupVote ? 'Cả nhóm cùng chốt' : 'Chủ phòng chọn sẵn'}
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-orange-50 border border-orange-200 text-orange-700 text-[11px] font-semibold">
                {isGroupVote ? 'Bình chọn chung' : 'Nhanh gọn'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {isGroupVote
                ? 'Hợp khi cả nhóm chưa biết đi đâu hoặc ăn gì.'
                : 'Hợp khi bạn đã chốt sẵn khu vực hoặc món ăn.'}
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

        {/* Animated Fast-GIF Preview Stage */}
        <div className="px-5">
          <div className="relative h-[200px] rounded-2xl bg-slate-50 border border-slate-200/80 overflow-hidden flex flex-col items-center justify-center p-4">
            {/* 3-segment progress bar */}
            <div className="absolute inset-x-4 top-3 grid grid-cols-3 gap-1.5">
              {[0, 1, 2].map((idx) => (
                <button
                  key={`${activeMode}-${idx}`}
                  type="button"
                  aria-label={`Bước ${idx + 1}`}
                  onClick={() => setStepIdx(idx)}
                  className="h-1 rounded-full bg-slate-200 overflow-hidden"
                >
                  <motion.div
                    key={`${activeMode}-${idx}-${stepIdx}`}
                    initial={{ width: idx < stepIdx ? '100%' : '0%' }}
                    animate={{ width: idx <= stepIdx ? '100%' : '0%' }}
                    transition={{
                      duration: idx === stepIdx && !prefersReducedMotion ? SLIDE_MS / 1000 : 0.15,
                      ease: 'linear',
                    }}
                    className="h-full bg-orange-600 rounded-full"
                  />
                </button>
              ))}
            </div>

            <AnimatePresence mode="wait">
              {!isGroupVote && stepIdx === 0 && (
                <motion.div
                  key="preset-0"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="w-full max-w-[270px] space-y-2 mt-1"
                >
                  {['Làng ĐH (KTX Khu A - B)', 'Thủ Đức / Lân cận'].map((area, i) => (
                    <motion.div
                      key={area}
                      initial={{ opacity: 0.5, scale: 0.97 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: i * 0.2 }}
                      className="rounded-xl bg-orange-600 text-white px-3.5 py-2.5 flex items-center justify-between text-xs font-bold shadow-xs"
                    >
                      <span className="inline-flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span>{area}</span>
                      </span>
                      <Check className="w-4 h-4 shrink-0" />
                    </motion.div>
                  ))}
                </motion.div>
              )}

              {!isGroupVote && stepIdx === 1 && (
                <motion.div
                  key="preset-1"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="w-full max-w-[270px] space-y-2 mt-1"
                >
                  <div className="rounded-xl bg-white border border-orange-200 px-3 py-2.5 space-y-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <Utensils className="w-3.5 h-3.5 text-orange-600" />
                      <span>Ăn uống</span>
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {['Lẩu', 'Nướng / BBQ', 'Ăn vặt'].map((sub, i) => (
                        <motion.span
                          key={sub}
                          initial={{ opacity: 0.5 }}
                          animate={{ opacity: 1 }}
                          transition={{ delay: i * 0.15 }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                            i === 0
                              ? 'bg-orange-600 text-white border-orange-600'
                              : 'bg-slate-50 text-slate-600 border-slate-200'
                          }`}
                        >
                          {sub}
                        </motion.span>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}

              {!isGroupVote && stepIdx === 2 && (
                <motion.div
                  key="preset-2"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="w-full max-w-[250px] rounded-2xl bg-white border border-slate-200 p-3 shadow-xs space-y-1.5 mt-1"
                >
                  <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                    <span>Quán lẩu khớp kèo</span>
                    <span className="text-orange-600 font-mono">Sẵn sàng</span>
                  </div>
                  <div className="h-10 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center gap-2 text-xs font-semibold text-orange-700">
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Vào phòng quẹt quán ngay</span>
                  </div>
                </motion.div>
              )}

              {isGroupVote && stepIdx === 0 && (
                <motion.div
                  key="vote-0"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="w-full max-w-[260px] rounded-2xl bg-white border border-slate-200 p-3.5 text-center space-y-2 mt-1"
                >
                  <div className="w-9 h-9 rounded-xl bg-orange-50 border border-orange-200 text-orange-600 inline-flex items-center justify-center mx-auto">
                    <Users className="w-4 h-4" />
                  </div>
                  <p className="text-xs font-bold text-slate-900">
                    Không cần chọn Khu vực / Món lúc tạo
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Gửi link / QR để bạn bè vào phòng vote cùng
                  </p>
                </motion.div>
              )}

              {isGroupVote && stepIdx === 1 && (
                <motion.div
                  key="vote-1"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="w-full max-w-[270px] space-y-2 mt-1"
                >
                  {[
                    { label: 'Thủ Đức · Lẩu', votes: '4 phiếu', pct: '85%' },
                    { label: 'Quận 1 · Cà phê', votes: '2 phiếu', pct: '45%' },
                  ].map((row, i) => (
                    <div
                      key={row.label}
                      className="rounded-xl bg-white border border-slate-200 px-3 py-2 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                        <span>{row.label}</span>
                        <span className="font-mono text-orange-600">{row.votes}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <motion.div
                          initial={{ width: '0%' }}
                          animate={{ width: row.pct }}
                          transition={{ delay: i * 0.15, duration: 0.45 }}
                          className={`h-full rounded-full ${i === 0 ? 'bg-orange-600' : 'bg-slate-400'}`}
                        />
                      </div>
                    </div>
                  ))}
                </motion.div>
              )}

              {isGroupVote && stepIdx === 2 && (
                <motion.div
                  key="vote-2"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="w-full max-w-[260px] rounded-2xl bg-white border border-emerald-200 p-3.5 text-center space-y-2 mt-1"
                >
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                    <Check className="w-3.5 h-3.5" />
                    <span>Đã chốt lựa chọn đông nhất</span>
                  </span>
                  <p className="text-xs font-bold text-slate-900">
                    Chủ phòng khóa bình chọn → tự lọc quán khớp để cả nhóm quẹt
                  </p>
                </motion.div>
              )}
            </AnimatePresence>

            <p className="absolute bottom-3 inset-x-4 text-center text-xs font-bold text-slate-700">
              {captions[stepIdx]}
            </p>
          </div>
        </div>

        {/* Mode Switcher + Actions */}
        <div className="p-5 pt-3.5 space-y-4">
          <div className="grid grid-cols-2 gap-1.5">
            {MODE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveMode(tab.id)}
                className={`h-9 rounded-xl text-xs font-semibold border transition-colors ${
                  activeMode === tab.id
                    ? 'bg-orange-50 text-orange-700 border-orange-300'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition-colors"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={() => {
                onSelectMode(activeMode);
                onClose();
              }}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Check className="w-4 h-4" />
              <span>Dùng chế độ này</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
