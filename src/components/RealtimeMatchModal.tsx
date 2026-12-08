import { motion } from 'motion/react';
import { ExternalLink, Heart, MapPin, Sparkles, Trophy, X } from 'lucide-react';
import { trackPlaceAnalyticsEvent } from '../services/publicCatalogService';
import { PlaceOption } from '../types/room';
import { formatPriceRange } from '../utils/calculations';
import { PlaceImage } from './PlaceImage';

export interface MatchedLiker {
  key: string;
  name: string;
  photoURL?: string;
}

interface RealtimeMatchModalProps {
  roomCode: string;
  place: PlaceOption;
  likers: MatchedLiker[];
  onViewLeaderboard: () => void;
  onDismiss: () => void;
}

const CONFETTI_PIECES = [
  { x: -130, y: -90, rotate: -45, color: 'bg-amber-300', delay: 0.02 },
  { x: -90, y: -120, rotate: 35, color: 'bg-emerald-300', delay: 0.06 },
  { x: -40, y: -105, rotate: -20, color: 'bg-white', delay: 0.04 },
  { x: 25, y: -125, rotate: 55, color: 'bg-yellow-200', delay: 0.08 },
  { x: 85, y: -110, rotate: -65, color: 'bg-rose-200', delay: 0.03 },
  { x: 135, y: -85, rotate: 40, color: 'bg-sky-200', delay: 0.07 },
  { x: -115, y: -45, rotate: 75, color: 'bg-orange-200', delay: 0.1 },
  { x: 110, y: -40, rotate: -70, color: 'bg-emerald-200', delay: 0.09 },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CK';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function RealtimeMatchModal({
  roomCode,
  place,
  likers,
  onViewLeaderboard,
  onDismiss,
}: RealtimeMatchModalProps) {
  const handleOpenMaps = () => {
    if (place.supabasePlaceId) {
      trackPlaceAnalyticsEvent({
        placeId: place.supabasePlaceId,
        eventType: 'place_open_map',
        roomId: roomCode,
      });
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="realtime-match-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/65 backdrop-blur-xs p-0 sm:p-4"
      onClick={onDismiss}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 24 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Celebratory Header Banner with Confetti Burst */}
        <div className="relative overflow-hidden bg-gradient-to-br from-orange-600 via-orange-500 to-amber-500 px-6 py-5 text-white">
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            {CONFETTI_PIECES.map((piece, idx) => (
              <motion.span
                key={idx}
                initial={{ opacity: 0, x: 0, y: 12, scale: 0.4, rotate: 0 }}
                animate={{
                  opacity: [0, 1, 1, 0],
                  x: piece.x,
                  y: piece.y,
                  scale: [0.4, 1.1, 0.9],
                  rotate: piece.rotate,
                }}
                transition={{ duration: 1.15, delay: piece.delay, ease: 'easeOut' }}
                className={`absolute w-2.5 h-2.5 rounded-xs ${piece.color}`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Đóng thông báo chốt kèo"
            className="absolute top-3 right-3 z-10 min-h-[40px] min-w-[40px] rounded-xl text-white/85 hover:text-white hover:bg-white/15 inline-flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="relative z-10 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-orange-100 mb-1">
            <Sparkles className="w-4 h-4" />
            <span>100% đồng thuận cả nhóm</span>
          </div>
          <h2
            id="realtime-match-title"
            className="relative z-10 text-2xl sm:text-3xl font-extrabold font-display leading-tight"
          >
            Chốt Kèo Thành Công!
          </h2>
          <p className="relative z-10 text-xs sm:text-sm text-orange-50 mt-1">
            Tất cả {likers.length} thành viên đang trong phòng đều quẹt thích địa điểm này.
          </p>
        </div>

        {/* Matched Venue Showcase */}
        <div className="p-5 sm:p-6 space-y-5">
          <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-50">
            <div className="aspect-[16/10] w-full bg-slate-200 relative overflow-hidden">
              <PlaceImage place={place} className="w-full h-full" />
              <div className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900/80 text-white text-xs font-bold backdrop-blur-xs">
                <Heart className="w-3.5 h-3.5 text-orange-400 fill-orange-400" />
                <span>
                  {likers.length}/{likers.length} thích
                </span>
              </div>
            </div>
            <div className="p-4 space-y-1.5">
              <h3 className="text-lg font-extrabold text-slate-900 leading-snug">
                {place.name}
              </h3>
              <p className="text-xs text-slate-600 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                <span className="truncate">{place.area}</span>
              </p>
              <p className="text-xs font-mono font-semibold text-slate-700 tabular-nums">
                {formatPriceRange(place.priceMin, place.priceMax)}
              </p>
            </div>
          </div>

          {/* Liker Avatars */}
          <div className="flex items-center gap-3">
            <div className="flex -space-x-2 shrink-0">
              {likers.slice(0, 6).map((liker) =>
                liker.photoURL ? (
                  <img
                    key={liker.key}
                    src={liker.photoURL}
                    alt={liker.name}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover border-2 border-white"
                  />
                ) : (
                  <div
                    key={liker.key}
                    className="w-8 h-8 rounded-full bg-orange-100 text-orange-700 text-[11px] font-bold flex items-center justify-center border-2 border-white"
                  >
                    {getInitials(liker.name)}
                  </div>
                )
              )}
            </div>
            <p className="text-xs text-slate-600 leading-snug min-w-0">
              <span className="font-semibold text-slate-900">
                {likers.map((l) => l.name).join(', ')}
              </span>{' '}
              đều chọn quán này
            </p>
          </div>

          {/* Actions */}
          <div className="space-y-2.5">
            <a
              href={place.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleOpenMaps}
              className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <MapPin className="w-4 h-4 shrink-0" />
              <span>Mở Google Maps</span>
              <ExternalLink className="w-4 h-4 shrink-0" />
            </a>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onViewLeaderboard}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Trophy className="w-4 h-4 shrink-0" />
                <span>Xem bảng xếp hạng</span>
              </button>
              <button
                type="button"
                onClick={onDismiss}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
              >
                Tiếp tục quẹt
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
