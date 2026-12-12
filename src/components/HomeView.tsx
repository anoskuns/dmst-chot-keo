import { FormEvent, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  CalendarDays,
  Compass,
  Hash,
  Heart,
  Plus,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  BRAND_ASSETS,
  HOME_GALLERY_IMAGES,
  shuffleHomeGalleryImages,
} from '../constants/brandAssets';
import { UserRoomHistoryEntry } from '../types/room';
import { ModeSwitcher } from './ModeSwitcher';

const SLIDE_INTERVAL_MS = 4200;

const HOME_FLOW_CARDS = [
  {
    id: 'mascot-hero',
    step: '01',
    title: 'Tạo & gửi link',
    desc: 'Chọn khu vực, bật bước cần dùng rồi gửi mã 6 ký tự.',
    src: BRAND_ASSETS.mascotHero,
    surfaceClass: 'bg-orange-50/80 border-orange-100',
    badgeClass: 'bg-white text-orange-700 border-orange-200',
  },
  {
    id: 'phone-vote',
    step: '02',
    title: 'Giờ rảnh & Giá kín',
    desc: 'Chấm lịch rảnh, giữ kín ngân sách cá nhân không ngại.',
    src: BRAND_ASSETS.phoneVote,
    surfaceClass: 'bg-emerald-50/80 border-emerald-100',
    badgeClass: 'bg-white text-emerald-700 border-emerald-200',
  },
  {
    id: 'schedule-notepad',
    step: '03',
    title: 'Quẹt quán hợp gu',
    desc: 'Quẹt chọn địa điểm, tự tổng hợp quán Top 1 cho cả nhóm.',
    src: BRAND_ASSETS.scheduleNotepad,
    surfaceClass: 'bg-sky-50/80 border-sky-100',
    badgeClass: 'bg-white text-sky-700 border-sky-200',
  },
  {
    id: 'backpack-camp',
    step: '04',
    title: 'Lịch trình đi xa',
    desc: 'Tùy chọn Trip Planner chia ngày, chia tiền cho chuyến dài.',
    src: BRAND_ASSETS.backpackCamp,
    surfaceClass: 'bg-amber-50/80 border-amber-100',
    badgeClass: 'bg-white text-amber-800 border-amber-200',
  },
] as const;

interface HomeViewProps {
  onCreateRoom: () => void;
  onJoinRoom: () => void;
  onQuickJoinCode?: (code: string) => void;
  onOpenRoom?: (code: string) => void;
  recentRooms?: UserRoomHistoryEntry[];
  onSwitchToSolo: () => void;
}

export function HomeView({
  onCreateRoom,
  onJoinRoom,
  onQuickJoinCode,
  onOpenRoom,
  recentRooms = [],
  onSwitchToSolo,
}: HomeViewProps) {
  const prefersReducedMotion = useReducedMotion();
  const [galleryImages, setGalleryImages] = useState(() =>
    shuffleHomeGalleryImages(HOME_GALLERY_IMAGES)
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [quickCode, setQuickCode] = useState('');
  const prevSourceRef = useRef(HOME_GALLERY_IMAGES);

  // Sync live when images are added/removed in `src/img assets/` during dev HMR
  useEffect(() => {
    if (prevSourceRef.current === HOME_GALLERY_IMAGES) return;
    prevSourceRef.current = HOME_GALLERY_IMAGES;
    setGalleryImages(shuffleHomeGalleryImages(HOME_GALLERY_IMAGES));
    setActiveIndex(0);
  }, [HOME_GALLERY_IMAGES]);

  // Auto-advance the ambient Gallery Art frame smoothly without user interaction
  useEffect(() => {
    if (prefersReducedMotion || galleryImages.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % galleryImages.length);
    }, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [prefersReducedMotion, galleryImages.length]);

  // Preload the next artwork in the sequence for zero-flash transitions
  useEffect(() => {
    if (galleryImages.length <= 1) return;
    const nextIdx = (activeIndex + 1) % galleryImages.length;
    const img = new Image();
    img.src = galleryImages[nextIdx].src;
  }, [activeIndex, galleryImages]);

  const currentArt =
    galleryImages.length > 0 ? galleryImages[activeIndex % galleryImages.length] : null;

  const handleQuickJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = quickCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleaned) {
      onJoinRoom();
      return;
    }
    if (onQuickJoinCode) {
      onQuickJoinCode(cleaned);
    } else {
      onJoinRoom();
    }
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-16 sm:pt-8 sm:pb-24 space-y-8 sm:space-y-12">
      {/* Mode Switcher */}
      <ModeSwitcher
        mode="group"
        onChangeMode={(next) => {
          if (next === 'solo') onSwitchToSolo();
        }}
      />

      {/* Framed Editorial Hero Bento */}
      <section className="bg-white rounded-[28px] sm:rounded-[32px] border border-slate-200/90 shadow-2xs p-5 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-stretch">
        {/* Left Column: Clear Headline + Primary CTAs + Inline Quick-Join */}
        <div className="lg:col-span-6 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <h1 className="text-3xl sm:text-5xl lg:text-[3.1rem] font-extrabold tracking-tight text-slate-900 leading-[1.1] font-display [text-wrap:balance]">
              Chốt lịch, ngân sách & quán đi chơi trong một phòng
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-lg">
              Không còn tin nhắn trôi dài. Cả nhóm chọn giờ rảnh, giữ kín mức chi riêng và quẹt tìm
              địa điểm hợp gu trong vài phút.
            </p>
          </div>

          <div className="space-y-4">
            {/* Primary Action Cluster */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={onCreateRoom}
                className="min-h-[50px] px-6 py-3 rounded-2xl bg-orange-600 text-white text-base font-semibold inline-flex items-center justify-center gap-2 hover:bg-orange-700 active:scale-[0.98] transition-all shadow-xs whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
              >
                <Plus className="w-5 h-5" aria-hidden="true" />
                <span>Tạo kèo mới</span>
              </button>

              <button
                type="button"
                onClick={onJoinRoom}
                className="min-h-[50px] px-5 py-3 rounded-2xl bg-slate-50 border border-slate-200 text-slate-900 text-base font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-100 hover:border-slate-300 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
              >
                <span>Tham gia kèo</span>
                <ArrowRight className="w-4 h-4 text-slate-500" aria-hidden="true" />
              </button>
            </div>

            {/* Inline Quick Room Code Entry */}
            <form
              onSubmit={handleQuickJoinSubmit}
              className="flex items-center gap-2 p-1.5 rounded-2xl bg-slate-50 border border-slate-200 focus-within:border-orange-400 focus-within:bg-white transition-colors"
            >
              <div className="flex items-center gap-2 pl-2.5 flex-1 min-w-0">
                <Hash className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                <input
                  type="text"
                  value={quickCode}
                  onChange={(e) => setQuickCode(e.target.value.toUpperCase())}
                  maxLength={10}
                  placeholder="Nhập mã phòng (VD: KEO826)..."
                  aria-label="Nhập nhanh mã phòng"
                  className="w-full min-h-[38px] bg-transparent text-sm font-mono font-semibold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:outline-none uppercase"
                />
              </div>
              <button
                type="submit"
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <span>Vào phòng</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Ambient Gallery Art + Live-Feel Mini Preview Strip */}
        <div className="lg:col-span-6 flex min-w-0">
          <div className="relative w-full aspect-[4/3] sm:aspect-[16/10] lg:aspect-auto lg:min-h-[410px] rounded-[22px] sm:rounded-[24px] overflow-hidden border border-slate-200/80 bg-slate-900 select-none">
            {currentArt ? (
              <AnimatePresence initial={false} mode="sync">
                <motion.img
                  key={`${activeIndex}-${currentArt.src}`}
                  src={currentArt.src}
                  alt={currentArt.alt}
                  draggable={false}
                  decoding="async"
                  initial={prefersReducedMotion ? { opacity: 1, x: 0 } : { x: '100%', scale: 1.04 }}
                  animate={{ x: '0%', scale: 1 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { x: '-100%', scale: 0.98 }}
                  transition={{
                    duration: prefersReducedMotion ? 0.01 : 0.85,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                />
              </AnimatePresence>
            ) : (
              <div className="absolute inset-0 bg-orange-50/70 flex items-center justify-center p-10">
                <img
                  src={BRAND_ASSETS.mascotHero}
                  alt=""
                  draggable={false}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
            )}

            {/* Subtle dark scrim only at bottom edge for legibility */}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-slate-950/65 via-slate-950/20 to-transparent pointer-events-none"
            />

            {/* Minimal Slide Counter Dots */}
            {galleryImages.length > 1 && (
              <div
                aria-hidden="true"
                className="absolute top-3.5 right-3.5 flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-slate-950/45 backdrop-blur-xs"
              >
                {galleryImages.slice(0, 6).map((item, idx) => {
                  const isCurrent = idx === activeIndex % Math.min(galleryImages.length, 6);
                  return (
                    <span
                      key={item.src}
                      className={`h-1.5 rounded-full transition-all duration-300 ${
                        isCurrent ? 'w-4 bg-white' : 'w-1.5 bg-white/45'
                      }`}
                    />
                  );
                })}
              </div>
            )}

            {/* Grounded Floating Preview Pill Strip */}
            
          </div>
        </div>
      </section>

      {/* Quick Resume Strip for Signed-In Users with Recent Rooms */}
      {recentRooms.length > 0 && onOpenRoom && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 font-display">
              Kèo gần đây của bạn
            </h2>
            <span className="text-xs text-slate-500"></span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {recentRooms.map((entry) => (
              <button
                key={entry.roomCode}
                type="button"
                onClick={() => onOpenRoom(entry.roomCode)}
                className="text-left bg-white hover:bg-orange-50/40 rounded-2xl border border-slate-200 hover:border-orange-300 p-4 flex items-center justify-between gap-3 transition-all active:scale-[0.99]"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono font-bold text-orange-700 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-md">
                      {entry.roomCode}
                    </span>
                    <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                      <Users className="w-3 h-3" />
                      {entry.memberCount || 1}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 truncate pt-0.5">
                    {entry.title || `Phòng ${entry.roomCode}`}
                  </p>
                  {entry.area && (
                    <p className="text-xs text-slate-500 truncate">{entry.area}</p>
                  )}
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 4-Card Visual Journey Bento (Mobile-Friendly Horizontal Row -> Desktop 4-Column Grid) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 font-display">
              Chốt kèo gọn trong 4 bước
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Tự bật hoặc tắt từng bước tùy theo cuộc hẹn gần hay chuyến đi dài ngày.
            </p>
          </div>
          <button
            type="button"
            onClick={onSwitchToSolo}
            className="self-start sm:self-auto text-xs sm:text-sm font-semibold text-orange-700 hover:text-orange-800 inline-flex items-center gap-1.5"
          >
            <Compass className="w-4 h-4" aria-hidden="true" />
            <span>Đi một mình? Tìm quán nhanh</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          {HOME_FLOW_CARDS.map((card) => (
            <div
              key={card.id}
              className={`rounded-3xl border p-4 sm:p-5 flex flex-row sm:flex-col items-center sm:items-stretch gap-4 sm:gap-4 min-w-0 ${card.surfaceClass}`}
            >
              <div className="w-20 h-20 sm:w-full sm:h-32 shrink-0 flex items-center justify-center">
                <img
                  src={card.src}
                  alt={card.title}
                  draggable={false}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain drop-shadow-[0_8px_14px_rgba(15,23,42,0.08)]"
                />
              </div>

              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[11px] font-mono font-bold tabular-nums ${card.badgeClass}`}
                  >
                    {card.step}
                  </span>
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900 font-display truncate">
                    {card.title}
                  </h3>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{card.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
