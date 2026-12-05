import { useEffect, useState } from 'react';
import { motion, PanInfo, useMotionValue, useTransform } from 'motion/react';
import {
  Bookmark,
  Captions,
  ExternalLink,
  Heart,
  MapPin,
  Pause,
  Play,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { PlaceOption, PlaceVoteValue, SwipeCardStyle } from '../types/room';
import { formatPriceRange } from '../utils/calculations';
import { PlaceImage } from './PlaceImage';

interface PlaceSwipeCardProps {
  place: PlaceOption;
  cardStyle: SwipeCardStyle;
  likes?: number;
  budgetFit?: 'fit' | 'stretch' | 'over' | 'unknown';
  currentVote?: PlaceVoteValue;
  isLocked?: boolean;
  isBookmarked?: boolean;
  onToggleBookmark?: () => void;
  onVote: (vote: PlaceVoteValue) => void;
}

const cardVariants = {
  initial: { scale: 0.95, opacity: 0, y: 14 },
  animate: {
    scale: 1,
    opacity: 1,
    y: 0,
    x: 0,
    rotate: 0,
    transition: { type: 'spring' as const, stiffness: 380, damping: 30, mass: 0.85 },
  },
  exit: (direction: PlaceVoteValue | null) => ({
    x: direction === 'like' ? 360 : direction === 'skip' ? -360 : 0,
    rotate: direction === 'like' ? 14 : direction === 'skip' ? -14 : 0,
    opacity: 0,
    scale: 0.92,
    transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] },
  }),
};

export function PlaceSwipeCard({
  place,
  cardStyle,
  likes,
  budgetFit = 'unknown',
  isLocked = false,
  isBookmarked = false,
  onToggleBookmark,
  onVote,
}: PlaceSwipeCardProps) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-240, 0, 240], [-13, 0, 13]);
  const likeOpacity = useTransform(x, [20, 105], [0, 1]);
  const skipOpacity = useTransform(x, [-105, -20], [1, 0]);
  const likeTintOpacity = useTransform(x, [0, 150], [0, 0.26]);
  const skipTintOpacity = useTransform(x, [-150, 0], [0.26, 0]);

  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [showCaptions, setShowCaptions] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(0);

  const duration = place.videoReview.durationSec || 18;

  useEffect(() => {
    setElapsedSec(0);
    setIsPlaying(true);
  }, [place.id, cardStyle]);

  useEffect(() => {
    if (cardStyle !== 'video' || !isPlaying) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => (prev + 0.2 >= duration ? 0 : +(prev + 0.2).toFixed(1)));
    }, 200);
    return () => window.clearInterval(timer);
  }, [cardStyle, isPlaying, duration]);

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (isLocked) return;
    if (info.offset.x > 88 || info.velocity.x > 420) {
      onVote('like');
    } else if (info.offset.x < -88 || info.velocity.x < -420) {
      onVote('skip');
    }
  };

  if (cardStyle === 'video') {
    const captions = place.videoReview.captions;
    const beatCount = Math.max(1, captions.length);
    const beatLength = duration / beatCount;
    const captionIdx = Math.min(beatCount - 1, Math.floor(elapsedSec / beatLength));
    const currentCaption = captions[captionIdx] || place.description;
    const formattedSec = `0:${String(Math.floor(elapsedSec)).padStart(2, '0')}`;
    const formattedDuration = `0:${String(duration).padStart(2, '0')}`;

    return (
      <motion.div
        key={`${place.id}-video`}
        variants={cardVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        style={{ x, rotate }}
        drag={isLocked ? false : 'x'}
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.72}
        onDragEnd={handleDragEnd}
        className={`relative h-[500px] sm:h-[540px] rounded-[28px] overflow-hidden bg-slate-950 border border-slate-800 shadow-xl select-none touch-pan-y ${
          isLocked ? '' : 'cursor-grab active:cursor-grabbing'
        }`}
      >
        {/* Cinematic Animated Backdrop */}
        <motion.div
          animate={
            isPlaying
              ? { scale: [1.04, 1.13, 1.07], x: [0, -14, 10], y: [0, -8, 6] }
              : { scale: 1.04, x: 0, y: 0 }
          }
          transition={
            isPlaying
              ? { duration: 15, repeat: Infinity, repeatType: 'mirror', ease: 'easeInOut' }
              : { duration: 0.3 }
          }
          className="absolute inset-0"
        >
          <PlaceImage place={place} className="w-full h-full pointer-events-none" />
        </motion.div>

        <div
          onClick={() => setIsPlaying((p) => !p)}
          className="absolute inset-0 bg-gradient-to-b from-black/65 via-black/10 to-black/92"
        />

        {/* Drag Direction Tints */}
        <motion.div
          style={{ opacity: likeTintOpacity }}
          className="pointer-events-none absolute inset-0 bg-emerald-500 z-10"
        />
        <motion.div
          style={{ opacity: skipTintOpacity }}
          className="pointer-events-none absolute inset-0 bg-rose-500 z-10"
        />

        {/* Angled Swipe Stamps */}
        <motion.div
          style={{ opacity: likeOpacity }}
          className="pointer-events-none absolute top-16 left-5 z-20 -rotate-12 rounded-2xl border-2 border-white/80 bg-emerald-600/95 text-white px-4 py-1.5 text-sm font-extrabold tracking-wide inline-flex items-center gap-1.5 shadow-lg"
        >
          <Heart className="w-4 h-4 fill-white" />
          <span>THÍCH</span>
        </motion.div>

        <motion.div
          style={{ opacity: skipOpacity }}
          className="pointer-events-none absolute top-16 right-5 z-20 rotate-12 rounded-2xl border-2 border-white/80 bg-rose-600/95 text-white px-4 py-1.5 text-sm font-extrabold tracking-wide inline-flex items-center gap-1.5 shadow-lg"
        >
          <X className="w-4 h-4" />
          <span>BỎ QUA</span>
        </motion.div>

        {/* Segmented Story Progress Bars */}
        <div className="absolute inset-x-0 top-0 z-10 p-4 space-y-2.5 pointer-events-none">
          <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${beatCount}, 1fr)` }}>
            {Array.from({ length: beatCount }).map((_, idx) => {
              const fill =
                idx < captionIdx
                  ? 100
                  : idx === captionIdx
                    ? Math.min(100, ((elapsedSec - idx * beatLength) / beatLength) * 100)
                    : 0;
              return (
                <div key={idx} className="h-1 rounded-full bg-white/30 overflow-hidden">
                  <div
                    className="h-full bg-white transition-[width] duration-200 ease-linear"
                    style={{ width: `${fill}%` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between text-xs text-white/90 font-medium">
            <span>
              {place.videoReview.creatorHandle} · {place.videoReview.viewsLabel}
            </span>
            <span className="font-mono tabular-nums text-[11px]">
              {formattedSec} / {formattedDuration}
            </span>
          </div>
        </div>

        {!isPlaying && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsPlaying(true);
            }}
            aria-label="Phát video"
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-16 h-16 rounded-full bg-black/60 backdrop-blur-md text-white flex items-center justify-center hover:bg-black/80 transition-colors"
          >
            <Play className="w-7 h-7 fill-white ml-0.5" />
          </button>
        )}

        {/* Right Action Rail */}
        <div
          className="absolute right-3.5 bottom-24 z-20 flex flex-col items-center gap-2.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
            className="min-w-[44px] min-h-[44px] rounded-full bg-black/50 backdrop-blur-md text-white border border-white/15 flex items-center justify-center hover:bg-black/75 transition-colors"
          >
            {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={() => setShowCaptions((c) => !c)}
            aria-label="Phụ đề"
            className={`min-w-[44px] min-h-[44px] rounded-full backdrop-blur-md border flex items-center justify-center transition-colors ${
              showCaptions
                ? 'bg-orange-600/95 border-orange-400/50 text-white'
                : 'bg-black/50 border-white/15 text-white/80 hover:bg-black/75'
            }`}
          >
            <Captions className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setIsMuted((m) => !m)}
            aria-label="Âm thanh"
            className="min-w-[44px] min-h-[44px] rounded-full bg-black/50 backdrop-blur-md text-white border border-white/15 flex items-center justify-center hover:bg-black/75 transition-colors"
          >
            {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>

          {onToggleBookmark && (
            <button
              type="button"
              onClick={onToggleBookmark}
              aria-label={isBookmarked ? 'Bỏ lưu quán' : 'Lưu quán yêu thích'}
              className={`min-w-[44px] min-h-[44px] rounded-full backdrop-blur-md border flex items-center justify-center transition-colors ${
                isBookmarked
                  ? 'bg-orange-600 border-orange-400 text-white'
                  : 'bg-black/50 border-white/15 text-white hover:bg-black/75'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-white' : ''}`} />
            </button>
          )}

          <a
            href={place.googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Google Maps ${place.name}`}
            className="min-w-[44px] min-h-[44px] rounded-full bg-black/50 backdrop-blur-md text-white border border-white/15 flex items-center justify-center hover:bg-orange-600 transition-colors"
          >
            <MapPin className="w-5 h-5" />
          </a>

          {typeof likes === 'number' && (
            <span className="text-[11px] font-mono font-bold text-white tabular-nums">
              {likes}
            </span>
          )}
        </div>

        {/* Bottom Caption + Venue Identity */}
        <div
          className="absolute inset-x-0 bottom-0 z-10 p-5 pr-16 text-white space-y-2.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {showCaptions && (
            <div className="rounded-2xl bg-black/60 backdrop-blur-md px-3.5 py-2.5 text-xs sm:text-sm text-white leading-snug border border-white/15">
              “{currentCaption}”
            </div>
          )}

          <div className="space-y-1">
            <h3 className="text-xl sm:text-2xl font-extrabold leading-tight font-display">
              {place.name}
            </h3>
            <p className="text-xs font-mono font-semibold text-white/95 tabular-nums">
              {formatPriceRange(place.priceMin, place.priceMax)} · {place.area}
            </p>
            <p className="text-[11px] text-white/80 truncate">
              {place.tags.map((t) => `#${t}`).join(' · ')}
            </p>
          </div>
        </div>
      </motion.div>
    );
  }

  /* Elevated Full-Bleed Editorial Static Card */
  return (
    <motion.div
      key={`${place.id}-static`}
      variants={cardVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      style={{ x, rotate }}
      drag={isLocked ? false : 'x'}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.72}
      onDragEnd={handleDragEnd}
      className={`relative h-[490px] sm:h-[525px] rounded-[28px] overflow-hidden bg-slate-900 border border-slate-200/80 shadow-xl select-none touch-pan-y ${
        isLocked ? '' : 'cursor-grab active:cursor-grabbing'
      }`}
    >
      {/* Full-bleed high-impact venue photography */}
      <PlaceImage place={place} className="w-full h-full pointer-events-none" />

      {/* Measured editorial scrim for crisp contrast */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/45 to-slate-950/20" />

      {/* Subtle directional glow while dragging */}
      <motion.div
        style={{ opacity: likeTintOpacity }}
        className="pointer-events-none absolute inset-0 bg-emerald-500 z-10"
      />
      <motion.div
        style={{ opacity: skipTintOpacity }}
        className="pointer-events-none absolute inset-0 bg-rose-500 z-10"
      />

      {/* Angled Swipe Stamps */}
      <motion.div
        style={{ opacity: likeOpacity }}
        className="pointer-events-none absolute top-6 left-5 z-20 -rotate-12 rounded-2xl border-2 border-white/85 bg-emerald-600/95 text-white px-4 py-1.5 text-sm font-extrabold tracking-wide inline-flex items-center gap-1.5 shadow-lg"
      >
        <Heart className="w-4 h-4 fill-white" />
        <span>THÍCH</span>
      </motion.div>

      <motion.div
        style={{ opacity: skipOpacity }}
        className="pointer-events-none absolute top-6 right-5 z-20 rotate-12 rounded-2xl border-2 border-white/85 bg-rose-600/95 text-white px-4 py-1.5 text-sm font-extrabold tracking-wide inline-flex items-center gap-1.5 shadow-lg"
      >
        <X className="w-4 h-4" />
        <span>BỎ QUA</span>
      </motion.div>

      {/* Top Row: Quiet unboxed category + Bookmark action */}
      <div
        className="absolute inset-x-0 top-0 z-10 p-4 sm:p-5 flex items-center justify-between gap-3"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <p className="text-xs font-semibold text-white/95 drop-shadow-xs truncate">
          {place.category} · {place.area}
        </p>

        <div className="flex items-center gap-2 shrink-0">
          {typeof likes === 'number' && (
            <span className="text-xs font-mono font-bold text-white/95 tabular-nums drop-shadow-xs">
              {likes} thích
            </span>
          )}
          {onToggleBookmark && (
            <button
              type="button"
              onClick={onToggleBookmark}
              aria-label={isBookmarked ? 'Bỏ lưu quán' : 'Lưu quán yêu thích'}
              className={`min-w-[40px] min-h-[40px] rounded-full backdrop-blur-md border flex items-center justify-center transition-colors ${
                isBookmarked
                  ? 'bg-orange-600 border-orange-400 text-white'
                  : 'bg-black/40 border-white/20 text-white hover:bg-black/65'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-white' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {/* Bottom Full-Bleed Overlay Details */}
      <div
        className="absolute inset-x-0 bottom-0 z-10 p-5 sm:p-6 text-white space-y-3"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="space-y-1">
          <h3 className="text-2xl sm:text-[1.7rem] font-extrabold leading-tight font-display">
            {place.name}
          </h3>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm">
            <span className="font-mono font-bold text-white tabular-nums">
              {formatPriceRange(place.priceMin, place.priceMax)}
            </span>
            {budgetFit === 'fit' && (
              <span className="font-semibold text-emerald-300">· Trong ngân sách</span>
            )}
            {budgetFit === 'stretch' && (
              <span className="font-semibold text-amber-300">· Sát ngưỡng</span>
            )}
            {budgetFit === 'over' && (
              <span className="font-semibold text-rose-300">· Cao hơn ngưỡng</span>
            )}
          </div>
        </div>

        <p className="text-xs sm:text-sm text-white/85 leading-relaxed line-clamp-2">
          {place.description}
        </p>

        <div className="pt-2.5 border-t border-white/15 flex items-center justify-between gap-3">
          <p className="text-[11px] sm:text-xs font-medium text-white/80 truncate">
            {place.tags.map((tag) => `#${tag}`).join(' · ')}
          </p>

          <a
            href={place.googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <MapPin className="w-3.5 h-3.5 text-orange-300 shrink-0" />
            <span>Google Maps</span>
            <ExternalLink className="w-3 h-3 opacity-80 shrink-0" />
          </a>
        </div>
      </div>
    </motion.div>
  );
}
