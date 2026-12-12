import { useEffect, useRef, useState } from 'react';
import { motion, PanInfo, useMotionValue, useTransform } from 'motion/react';
import {
  Bookmark,
  Captions,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Heart,
  Loader2,
  MapPin,
  Pause,
  Play,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  getTikTokPlayerUrl,
  isSafeTikTokEmbedUrl,
  isTikTokShortLink,
  resolveTikTokShortUrl,
} from '../lib/mediaValidation';
import { isSafeHttpUrl } from '../lib/supabase';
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
  onOpenMap?: () => void;
  onVote: (vote: PlaceVoteValue) => void;
}

const cardVariants = {
  initial: { scale: 0.96, opacity: 0.85, y: 8 },
  animate: {
    scale: 1,
    opacity: 1,
    y: 0,
    x: 0,
    rotate: 0,
    transition: { type: 'spring' as const, stiffness: 460, damping: 34, mass: 0.7 },
  },
  exit: (direction: PlaceVoteValue | null) => ({
    x: direction === 'like' ? 420 : direction === 'skip' ? -420 : 0,
    rotate: direction === 'like' ? 16 : direction === 'skip' ? -16 : 0,
    opacity: 0,
    scale: 0.94,
    transition: { duration: 0.19, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] },
  }),
};

function triggerSubtleHaptic(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(10);
    }
  } catch {
    // Ignore on browsers without vibration support
  }
}

export function PlaceSwipeCard({
  place,
  cardStyle,
  likes,
  budgetFit = 'unknown',
  isLocked = false,
  isBookmarked = false,
  onToggleBookmark,
  onOpenMap,
  onVote,
}: PlaceSwipeCardProps) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-240, 0, 240], [-14, 0, 14]);
  const likeOpacity = useTransform(x, [14, 78], [0, 1]);
  const skipOpacity = useTransform(x, [-78, -14], [1, 0]);
  const likeTintOpacity = useTransform(x, [0, 130], [0, 0.24]);
  const skipTintOpacity = useTransform(x, [-130, 0], [0.24, 0]);

  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [showCaptions, setShowCaptions] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [videoIdx, setVideoIdx] = useState(0);
  const [resolvedTikTokUrls, setResolvedTikTokUrls] = useState<Record<string, string>>({});
  const [resolvingTikTokId, setResolvingTikTokId] = useState<string | null>(null);
  const [tikTokIframeLoadedKey, setTikTokIframeLoadedKey] = useState<string>('');

  const videoRef = useRef<HTMLVideoElement | null>(null);

  const gallery =
    place.galleryImages && place.galleryImages.length > 0
      ? place.galleryImages
      : place.imageUrl
        ? [place.imageUrl]
        : [];
  const activePhotoUrl = gallery[photoIdx] || place.imageUrl;

  const realVideos = place.realVideos ?? [];
  const hasRealVideos = realVideos.length > 0;
  const activeRealVideo = hasRealVideos ? realVideos[Math.min(videoIdx, realVideos.length - 1)] : null;

  const duration = place.videoReview.durationSec || 18;
  const safeMapsUrl = isSafeHttpUrl(place.googleMapsUrl) ? place.googleMapsUrl : '#';

  useEffect(() => {
    setElapsedSec(0);
    setIsPlaying(true);
    setPhotoIdx(0);
    setVideoIdx(0);
  }, [place.id, cardStyle]);

  // Sync HTML5 video play/pause & mute state when rendering real uploaded MP4/WebM
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = isMuted;
    if (isPlaying) {
      el.play().catch(() => {
        // Autoplay may be blocked by browser policy until user gesture
      });
    } else {
      el.pause();
    }
  }, [isPlaying, isMuted, activeRealVideo?.id, cardStyle]);

  // Auto-resolve short TikTok links (vt.tiktok.com / vm.tiktok.com) to Player v1 via /api/resolve-tiktok
  useEffect(() => {
    if (cardStyle !== 'video' || !activeRealVideo || activeRealVideo.sourceType !== 'tiktok') {
      return;
    }
    const directPlayerUrl = getTikTokPlayerUrl(activeRealVideo.embedUrl, activeRealVideo.sourceUrl);
    if (directPlayerUrl || resolvedTikTokUrls[activeRealVideo.id]) return;
    if (!isTikTokShortLink(activeRealVideo.sourceUrl)) return;

    let cancelled = false;
    setResolvingTikTokId(activeRealVideo.id);
    void resolveTikTokShortUrl(activeRealVideo.sourceUrl).then((res) => {
      if (cancelled) return;
      setResolvingTikTokId((cur) => (cur === activeRealVideo.id ? null : cur));
      if (res.ok && res.playerUrl) {
        setResolvedTikTokUrls((prev) => ({ ...prev, [activeRealVideo.id]: res.playerUrl }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [cardStyle, activeRealVideo, resolvedTikTokUrls]);

  // Story timer for fallback cinematic preview (only when no real video is attached)
  useEffect(() => {
    if (cardStyle !== 'video' || hasRealVideos || !isPlaying) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => (prev + 0.2 >= duration ? 0 : +(prev + 0.2).toFixed(1)));
    }, 200);
    return () => window.clearInterval(timer);
  }, [cardStyle, hasRealVideos, isPlaying, duration]);

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (isLocked) return;
    if (info.offset.x > 68 || info.velocity.x > 320) {
      triggerSubtleHaptic();
      onVote('like');
    } else if (info.offset.x < -68 || info.velocity.x < -320) {
      triggerSubtleHaptic();
      onVote('skip');
    }
  };

  if (cardStyle === 'video') {
    /* ===== REAL PUBLISHED VIDEO MODE (Supabase MP4/WebM or TikTok Player v1) ===== */
    if (hasRealVideos && activeRealVideo) {
      const isUploaded =
        activeRealVideo.sourceType === 'uploaded' && isSafeHttpUrl(activeRealVideo.sourceUrl);
      const computedTikTokPlayerUrl =
        activeRealVideo.sourceType === 'tiktok'
          ? getTikTokPlayerUrl(activeRealVideo.embedUrl, activeRealVideo.sourceUrl) ||
            resolvedTikTokUrls[activeRealVideo.id] ||
            ''
          : '';
      const isTikTokEmbed =
        activeRealVideo.sourceType === 'tiktok' &&
        Boolean(computedTikTokPlayerUrl) &&
        isSafeTikTokEmbedUrl(computedTikTokPlayerUrl);
      const isTikTokResolving =
        activeRealVideo.sourceType === 'tiktok' && resolvingTikTokId === activeRealVideo.id;
      const isLandscapeOrSquare =
        activeRealVideo.aspectRatio === 'landscape' || activeRealVideo.aspectRatio === 'square';

      return (
        <motion.div
          key={`${place.id}-real-video`}
          variants={cardVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          style={{ x, rotate, willChange: 'transform' }}
          drag={isLocked ? false : 'x'}
          dragSnapToOrigin
          dragDirectionLock
          dragMomentum={false}
          onDragEnd={handleDragEnd}
          className={`relative h-[min(64dvh,500px)] sm:h-[575px] rounded-[28px] overflow-hidden bg-slate-950 border border-slate-800 shadow-xl select-none touch-pan-y ${
            isLocked ? '' : 'cursor-grab active:cursor-grabbing'
          }`}
        >
          {isTikTokEmbed || isTikTokResolving ? (
            /* Dedicated TikTok Player v1 layout: strict 9:16 box, zero white borders, official referrerPolicy & allow */
            <div className="relative z-10 h-full flex flex-col bg-slate-950">
              {/* Top Bar */}
              <div
                className="shrink-0 px-4 pt-3 pb-1.5 space-y-2"
                onPointerDown={(e) => e.stopPropagation()}
              >
                {realVideos.length > 1 && (
                  <div
                    className="grid gap-1.5"
                    style={{ gridTemplateColumns: `repeat(${realVideos.length}, 1fr)` }}
                  >
                    {realVideos.map((v, idx) => (
                      <button
                        key={v.id}
                        type="button"
                        aria-label={`Video ${idx + 1}`}
                        onClick={() => setVideoIdx(idx)}
                        className={`h-1.5 rounded-full transition-colors ${
                          idx === videoIdx ? 'bg-white' : 'bg-white/30 hover:bg-white/55'
                        }`}
                      />
                    ))}
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 text-xs text-white/95 font-medium">
                  <span className="truncate">TikTok Review · {activeRealVideo.title}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {activeRealVideo.sourceUrl && isSafeHttpUrl(activeRealVideo.sourceUrl) && (
                      <a
                        href={activeRealVideo.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Mở video trên TikTok"
                        className="h-7 px-2 rounded-full bg-white/10 hover:bg-white/20 text-white/90 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                      >
                        <span>TikTok</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {realVideos.length > 1 && (
                      <>
                        <button
                          type="button"
                          aria-label="Video trước"
                          onClick={() =>
                            setVideoIdx((prev) => (prev - 1 + realVideos.length) % realVideos.length)
                          }
                          className="w-7 h-7 rounded-full bg-white/10 text-white inline-flex items-center justify-center hover:bg-white/20"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Video tiếp theo"
                          onClick={() => setVideoIdx((prev) => (prev + 1) % realVideos.length)}
                          className="w-7 h-7 rounded-full bg-white/10 text-white inline-flex items-center justify-center hover:bg-white/20"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Center Stage: Explicit 9:16 Black Player + Non-overlapping Right Rail */}
              <div
                className="flex-1 min-h-0 px-3 sm:px-4 flex items-center justify-center gap-2.5 sm:gap-3"
                onPointerDown={(e) => e.stopPropagation()}
              >
                {(() => {
                  const iframeKey = `${activeRealVideo.id}-${computedTikTokPlayerUrl}`;
                  const isIframeReady = tikTokIframeLoadedKey === iframeKey;
                  return (
                    <div className="relative w-[224px] sm:w-[244px] aspect-[9/16] shrink-0 rounded-2xl overflow-hidden bg-black border-0 shadow-2xl">
                      {(isTikTokResolving || !isIframeReady) && (
                        <div className="pointer-events-none absolute inset-0 z-10 bg-black flex flex-col items-center justify-center gap-2 text-white/80 text-xs px-4 text-center">
                          <Loader2 className="w-5 h-5 animate-spin text-orange-400" />
                          <span>Đang tải video TikTok...</span>
                        </div>
                      )}
                      {!isTikTokResolving && (
                        <iframe
                          key={iframeKey}
                          src={computedTikTokPlayerUrl}
                          title={activeRealVideo.title}
                          onLoad={() => setTikTokIframeLoadedKey(iframeKey)}
                          className="absolute inset-0 block w-full h-full border-0 bg-black"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                          referrerPolicy="strict-origin-when-cross-origin"
                        />
                      )}
                    </div>
                  );
                })()}

                {/* Bookmark & Location buttons cleanly outside the 9:16 player frame */}
                <div className="shrink-0 self-end pb-1 flex flex-col items-center gap-2.5">
                  {onToggleBookmark && (
                    <button
                      type="button"
                      onClick={onToggleBookmark}
                      aria-label={isBookmarked ? 'Bỏ lưu quán' : 'Lưu quán yêu thích'}
                      className={`min-w-[42px] min-h-[42px] rounded-full backdrop-blur-md border flex items-center justify-center transition-colors ${
                        isBookmarked
                          ? 'bg-orange-600 border-orange-400 text-white'
                          : 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                      }`}
                    >
                      <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-white' : ''}`} />
                    </button>
                  )}

                  <a
                    href={safeMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={onOpenMap}
                    aria-label={`Google Maps ${place.name}`}
                    className="min-w-[42px] min-h-[42px] rounded-full bg-white/10 backdrop-blur-md text-white border border-white/15 flex items-center justify-center hover:bg-orange-600 hover:border-orange-400 transition-colors"
                  >
                    <MapPin className="w-4 h-4" />
                  </a>

                  {typeof likes === 'number' && (
                    <span className="text-[11px] font-mono font-bold text-white/90 tabular-nums">
                      {likes}
                    </span>
                  )}
                </div>
              </div>

              {/* Bottom Venue Identity (strictly below player, never overlaps controls) */}
              <div
                className="shrink-0 px-4 sm:px-5 pt-2.5 pb-4 text-white space-y-0.5"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <h3 className="text-lg sm:text-xl font-extrabold leading-tight font-display truncate">
                  {place.name}
                </h3>
                <p className="text-xs font-mono font-semibold text-white/90 tabular-nums truncate">
                  {formatPriceRange(place.priceMin, place.priceMax)} · {place.area}
                </p>
                {activeRealVideo.description && (
                  <p className="text-xs text-white/75 line-clamp-1">
                    {activeRealVideo.description}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Uploaded MP4/WebM Stage or Fallback Link */}
              {isUploaded ? (
                <div
                  onClick={() => setIsPlaying((p) => !p)}
                  className="absolute inset-0 bg-slate-950 flex items-center justify-center"
                >
                  {isLandscapeOrSquare && (
                    <div className="absolute inset-0 opacity-30 blur-xl scale-110 pointer-events-none">
                      <PlaceImage place={place} className="w-full h-full" />
                    </div>
                  )}
                  <video
                    ref={videoRef}
                    key={activeRealVideo.id}
                    src={activeRealVideo.sourceUrl}
                    poster={
                      activeRealVideo.thumbnailUrl && isSafeHttpUrl(activeRealVideo.thumbnailUrl)
                        ? activeRealVideo.thumbnailUrl
                        : place.imageUrl || undefined
                    }
                    autoPlay
                    loop
                    muted={isMuted}
                    playsInline
                    className={
                      isLandscapeOrSquare
                        ? 'relative z-1 w-full max-h-[68%] object-contain bg-black/80 shadow-lg'
                        : 'w-full h-full object-cover'
                    }
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/65 via-transparent to-black/90 z-2" />
                </div>
              ) : (
                <div className="absolute inset-0">
                  <PlaceImage place={place} className="w-full h-full pointer-events-none" />
                  <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-black/40 to-black/92" />
                  <div
                    className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center z-10"
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <p className="text-sm font-semibold text-white mb-3 max-w-xs">
                      {activeRealVideo.title}
                    </p>
                    {activeRealVideo.sourceUrl && isSafeHttpUrl(activeRealVideo.sourceUrl) && (
                      <a
                        href={activeRealVideo.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-11 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-lg"
                      >
                        <Play className="w-4 h-4 fill-white" />
                        <span>Xem video trên TikTok</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              )}

              {/* Top Bar: Video segments + switcher when multiple videos exist */}
              <div
                className="absolute inset-x-0 top-0 z-20 p-4 space-y-2"
                onPointerDown={(e) => e.stopPropagation()}
              >
                {realVideos.length > 1 && (
                  <div
                    className="grid gap-1.5"
                    style={{ gridTemplateColumns: `repeat(${realVideos.length}, 1fr)` }}
                  >
                    {realVideos.map((v, idx) => (
                      <button
                        key={v.id}
                        type="button"
                        aria-label={`Video ${idx + 1}`}
                        onClick={() => setVideoIdx(idx)}
                        className={`h-1.5 rounded-full transition-colors ${
                          idx === videoIdx ? 'bg-white' : 'bg-white/30 hover:bg-white/55'
                        }`}
                      />
                    ))}
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 text-xs text-white/95 font-medium">
                  <span className="truncate">
                    {activeRealVideo.sourceType === 'tiktok' ? 'TikTok Review' : 'Video Review'} ·{' '}
                    {activeRealVideo.title}
                  </span>
                  {realVideos.length > 1 && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label="Video trước"
                        onClick={() =>
                          setVideoIdx((prev) => (prev - 1 + realVideos.length) % realVideos.length)
                        }
                        className="w-7 h-7 rounded-full bg-black/50 text-white inline-flex items-center justify-center hover:bg-black/75"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Video tiếp theo"
                        onClick={() => setVideoIdx((prev) => (prev + 1) % realVideos.length)}
                        className="w-7 h-7 rounded-full bg-black/50 text-white inline-flex items-center justify-center hover:bg-black/75"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Action Rail (for uploaded video controls + bookmark + map) */}
              <div
                className="absolute right-3.5 bottom-24 z-20 flex flex-col items-center gap-2.5"
                onPointerDown={(e) => e.stopPropagation()}
              >
                {isUploaded && (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsPlaying((p) => !p)}
                      aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
                      className="min-w-[44px] min-h-[44px] rounded-full bg-black/55 backdrop-blur-md text-white border border-white/15 flex items-center justify-center hover:bg-black/80 transition-colors"
                    >
                      {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsMuted((m) => !m)}
                      aria-label={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
                      className="min-w-[44px] min-h-[44px] rounded-full bg-black/55 backdrop-blur-md text-white border border-white/15 flex items-center justify-center hover:bg-black/80 transition-colors"
                    >
                      {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                    </button>
                  </>
                )}

                {onToggleBookmark && (
                  <button
                    type="button"
                    onClick={onToggleBookmark}
                    aria-label={isBookmarked ? 'Bỏ lưu quán' : 'Lưu quán yêu thích'}
                    className={`min-w-[44px] min-h-[44px] rounded-full backdrop-blur-md border flex items-center justify-center transition-colors ${
                      isBookmarked
                        ? 'bg-orange-600 border-orange-400 text-white'
                        : 'bg-black/55 border-white/15 text-white hover:bg-black/80'
                    }`}
                  >
                    <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-white' : ''}`} />
                  </button>
                )}

                <a
                  href={safeMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={onOpenMap}
                  aria-label={`Google Maps ${place.name}`}
                  className="min-w-[44px] min-h-[44px] rounded-full bg-black/55 backdrop-blur-md text-white border border-white/15 flex items-center justify-center hover:bg-orange-600 transition-colors"
                >
                  <MapPin className="w-5 h-5" />
                </a>

                {typeof likes === 'number' && (
                  <span className="text-[11px] font-mono font-bold text-white tabular-nums">
                    {likes}
                  </span>
                )}
              </div>

              {/* Bottom Venue Identity */}
              <div
                className="absolute inset-x-0 bottom-0 z-20 p-5 pr-16 text-white space-y-1 pointer-events-auto"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <h3 className="text-xl sm:text-2xl font-extrabold leading-tight font-display truncate">
                  {place.name}
                </h3>
                <p className="text-xs font-mono font-semibold text-white/95 tabular-nums truncate">
                  {formatPriceRange(place.priceMin, place.priceMax)} · {place.area}
                </p>
                {activeRealVideo.description && (
                  <p className="text-xs text-white/80 line-clamp-1">{activeRealVideo.description}</p>
                )}
              </div>
            </>
          )}

          {/* Drag Direction Tints */}
          <motion.div
            style={{ opacity: likeTintOpacity }}
            className="pointer-events-none absolute inset-0 bg-emerald-500 z-20"
          />
          <motion.div
            style={{ opacity: skipTintOpacity }}
            className="pointer-events-none absolute inset-0 bg-rose-500 z-20"
          />

          {/* Angled Swipe Stamps */}
          <motion.div
            style={{ opacity: likeOpacity }}
            className="pointer-events-none absolute top-16 left-5 z-30 -rotate-12 rounded-2xl border-2 border-white/80 bg-emerald-600/95 text-white px-4 py-1.5 text-sm font-extrabold tracking-wide inline-flex items-center gap-1.5 shadow-lg"
          >
            <Heart className="w-4 h-4 fill-white" />
            <span>THÍCH</span>
          </motion.div>

          <motion.div
            style={{ opacity: skipOpacity }}
            className="pointer-events-none absolute top-16 right-5 z-30 rotate-12 rounded-2xl border-2 border-white/80 bg-rose-600/95 text-white px-4 py-1.5 text-sm font-extrabold tracking-wide inline-flex items-center gap-1.5 shadow-lg"
          >
            <X className="w-4 h-4" />
            <span>BỎ QUA</span>
          </motion.div>
        </motion.div>
      );
    }

    /* ===== FALLBACK CINEMATIC STORY MODE (When place has no real uploaded/TikTok video) ===== */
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
        style={{ x, rotate, willChange: 'transform' }}
        drag={isLocked ? false : 'x'}
        dragSnapToOrigin
        dragDirectionLock
        dragMomentum={false}
        onDragEnd={handleDragEnd}
        className={`relative h-[min(62dvh,470px)] sm:h-[540px] rounded-[28px] overflow-hidden bg-slate-950 border border-slate-800 shadow-xl select-none touch-pan-y ${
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
            href={safeMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onOpenMap}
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

        {/* Bottom Caption + Venue Identity (allows thumb swipe anywhere on text) */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 p-5 pr-16 text-white space-y-2.5">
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

  /* Elevated Full-Bleed Editorial Static Card (with multi-photo gallery support) */
  const placeForActivePhoto: PlaceOption =
    activePhotoUrl && activePhotoUrl !== place.imageUrl
      ? { ...place, imageUrl: activePhotoUrl }
      : place;

  return (
    <motion.div
      key={`${place.id}-static`}
      variants={cardVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      style={{ x, rotate, willChange: 'transform' }}
      drag={isLocked ? false : 'x'}
      dragSnapToOrigin
      dragDirectionLock
      dragMomentum={false}
      onDragEnd={handleDragEnd}
      className={`relative h-[min(60dvh,455px)] sm:h-[525px] rounded-[28px] overflow-hidden bg-slate-900 border border-slate-200/80 shadow-xl select-none touch-pan-y ${
        isLocked ? '' : 'cursor-grab active:cursor-grabbing'
      }`}
    >
      {/* Full-bleed high-impact venue photography */}
      <PlaceImage place={placeForActivePhoto} className="w-full h-full pointer-events-none" />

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
        className="pointer-events-none absolute top-10 left-5 z-20 -rotate-12 rounded-2xl border-2 border-white/85 bg-emerald-600/95 text-white px-4 py-1.5 text-sm font-extrabold tracking-wide inline-flex items-center gap-1.5 shadow-lg"
      >
        <Heart className="w-4 h-4 fill-white" />
        <span>THÍCH</span>
      </motion.div>

      <motion.div
        style={{ opacity: skipOpacity }}
        className="pointer-events-none absolute top-10 right-5 z-20 rotate-12 rounded-2xl border-2 border-white/85 bg-rose-600/95 text-white px-4 py-1.5 text-sm font-extrabold tracking-wide inline-flex items-center gap-1.5 shadow-lg"
      >
        <X className="w-4 h-4" />
        <span>BỎ QUA</span>
      </motion.div>

      {/* Multi-photo progress bars */}
      {gallery.length > 1 && (
        <div
          className="absolute inset-x-4 top-2.5 z-20 grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${gallery.length}, 1fr)` }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {gallery.map((url, idx) => (
            <button
              key={url}
              type="button"
              aria-label={`Ảnh ${idx + 1}`}
              onClick={() => setPhotoIdx(idx)}
              className={`h-1 rounded-full transition-colors ${
                idx === photoIdx ? 'bg-white' : 'bg-white/35 hover:bg-white/65'
              }`}
            />
          ))}
        </div>
      )}

      {/* Gallery prev/next buttons when place has multiple uploaded images */}
      {gallery.length > 1 && (
        <div
          className="absolute inset-x-3 top-1/2 -translate-y-1/2 z-10 flex items-center justify-between pointer-events-none"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            aria-label="Ảnh trước"
            onClick={() => setPhotoIdx((prev) => (prev - 1 + gallery.length) % gallery.length)}
            className="pointer-events-auto w-9 h-9 rounded-full bg-black/40 hover:bg-black/65 text-white backdrop-blur-xs flex items-center justify-center transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Ảnh tiếp theo"
            onClick={() => setPhotoIdx((prev) => (prev + 1) % gallery.length)}
            className="pointer-events-auto w-9 h-9 rounded-full bg-black/40 hover:bg-black/65 text-white backdrop-blur-xs flex items-center justify-center transition-colors"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Top Row: Quiet unboxed category + Bookmark action (only interactive button stops drag) */}
      <div
        className={`pointer-events-none absolute inset-x-0 z-10 px-4 sm:px-5 flex items-center justify-between gap-3 ${
          gallery.length > 1 ? 'top-6' : 'top-4 sm:top-5'
        }`}
      >
        <p className="text-xs font-semibold text-white/95 drop-shadow-xs truncate">
          {place.category} · {place.area}
        </p>

        <div
          className="pointer-events-auto flex items-center gap-2 shrink-0"
          onPointerDown={(e) => e.stopPropagation()}
        >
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

      {/* Bottom Full-Bleed Overlay Details (pointer-events-none on text so thumb swipes anywhere!) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 p-4 sm:p-6 text-white space-y-2.5 sm:space-y-3">
        <div className="space-y-1">
          <h3 className="text-xl sm:text-[1.7rem] font-extrabold leading-tight font-display">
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

        <div className="pt-2 border-t border-white/15 flex items-center justify-between gap-3">
          <p className="text-[11px] sm:text-xs font-medium text-white/80 truncate">
            {place.tags.map((tag) => `#${tag}`).join(' · ')}
          </p>

          <a
            href={safeMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onOpenMap}
            className="pointer-events-auto min-h-[40px] px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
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
