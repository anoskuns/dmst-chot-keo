import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Plus } from 'lucide-react';
import {
  BRAND_ASSETS,
  HOME_GALLERY_IMAGES,
  shuffleHomeGalleryImages,
} from '../constants/brandAssets';
import { ModeSwitcher } from './ModeSwitcher';

const SLIDE_INTERVAL_MS = 4200;

const HOME_BRAND_STRIP_CARDS = [
  {
    id: 'mascot-hero',
    src: BRAND_ASSETS.mascotHero,
    surfaceClass: 'bg-orange-50/75 border-orange-100/90',
  },
  {
    id: 'phone-vote',
    src: BRAND_ASSETS.phoneVote,
    surfaceClass: 'bg-emerald-50/75 border-emerald-100/90',
  },
  {
    id: 'schedule-notepad',
    src: BRAND_ASSETS.scheduleNotepad,
    surfaceClass: 'bg-sky-50/75 border-sky-100/90',
  },
  {
    id: 'backpack-camp',
    src: BRAND_ASSETS.backpackCamp,
    surfaceClass: 'bg-amber-50/75 border-amber-100/90',
  },
] as const;

interface HomeViewProps {
  onCreateRoom: () => void;
  onJoinRoom: () => void;
  onSwitchToSolo: () => void;
}

export function HomeView({
  onCreateRoom,
  onJoinRoom,
  onSwitchToSolo,
}: HomeViewProps) {
  const prefersReducedMotion = useReducedMotion();
  const [galleryImages, setGalleryImages] = useState(() =>
    shuffleHomeGalleryImages(HOME_GALLERY_IMAGES)
  );
  const [activeIndex, setActiveIndex] = useState(0);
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

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-16 sm:pt-10 sm:pb-24 space-y-16 sm:space-y-20">
      {/* Mode Switcher (Strictly inside main page, never in TopBar) */}
      <ModeSwitcher
        mode="group"
        onChangeMode={(next) => {
          if (next === 'solo') onSwitchToSolo();
        }}
      />

      {/* Asymmetric Modern Hero Section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
        {/* Left Column: Dominant Typographic Anchor + Primary CTA */}
        <div className="lg:col-span-6 flex flex-col justify-center space-y-7">
          <div className="space-y-4">
            <h1 className="text-4xl sm:text-5xl lg:text-[3.35rem] font-extrabold tracking-tight text-slate-900 leading-[1.08] font-display [text-wrap:balance]">
              Chốt lịch, ngân sách & quán đi chơi trong một phòng
            </h1>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-lg">
              Không còn tin nhắn trôi dài. Cả nhóm chọn giờ rảnh, giữ kín mức chi riêng, quẹt tìm
              địa điểm hợp gu và lên lịch trình chi tiết trong vài phút.
            </p>
          </div>

          {/* Primary Action Cluster */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              type="button"
              onClick={onCreateRoom}
              className="min-h-[52px] px-7 py-3.5 rounded-2xl bg-orange-600 text-white text-base font-semibold inline-flex items-center justify-center gap-2 hover:bg-orange-700 active:scale-[0.98] transition-all shadow-sm whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
              <span>Tạo kèo mới</span>
            </button>

            <button
              type="button"
              onClick={onJoinRoom}
              className="min-h-[52px] px-6 py-3.5 rounded-2xl bg-white border border-slate-300 text-slate-900 text-base font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-50 hover:border-slate-400 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
            >
              <span>Tham gia kèo</span>
              <ArrowRight className="w-4 h-4 text-slate-500" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Right Column: Pure Ambient Gallery Art Showcase (Non-interactive, Zero Text) */}
        <div className="lg:col-span-6 flex min-w-0">
          <div
            aria-hidden="true"
            className="relative w-full aspect-[16/10] lg:aspect-auto lg:min-h-[420px] rounded-[28px] overflow-hidden border border-slate-200/90 bg-slate-900 shadow-sm pointer-events-none select-none"
          >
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
                  className="absolute inset-0 w-full h-full object-cover"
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
          </div>
        </div>
      </section>

      {/* Pure Visual Brand Showcase Strip (Static, Non-interactive, Zero Text) */}
      <section
        aria-hidden="true"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 border-t border-slate-200 pt-10 pointer-events-none select-none"
      >
        {HOME_BRAND_STRIP_CARDS.map((card) => (
          <div
            key={card.id}
            className={`relative rounded-3xl border aspect-[4/3] sm:aspect-[5/4] p-4 sm:p-5 flex items-center justify-center overflow-hidden min-w-0 ${card.surfaceClass}`}
          >
            <img
              src={card.src}
              alt=""
              draggable={false}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain drop-shadow-[0_10px_18px_rgba(15,23,42,0.08)]"
            />
          </div>
        ))}
      </section>
    </main>
  );
}
