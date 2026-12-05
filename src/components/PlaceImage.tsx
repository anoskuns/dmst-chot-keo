import { useState } from 'react';
import { Coffee, Compass, Gamepad2, UtensilsCrossed } from 'lucide-react';
import { ActivityType, PlaceOption } from '../types/room';

interface PlaceImageProps {
  place: PlaceOption;
  className?: string;
}

const TONE_CLASSES: Record<PlaceOption['fallbackTone'], string> = {
  orange: 'from-orange-100 to-amber-50 text-orange-700',
  emerald: 'from-emerald-100 to-teal-50 text-emerald-700',
  sky: 'from-sky-100 to-slate-100 text-sky-700',
  amber: 'from-amber-100 to-yellow-50 text-amber-800',
  rose: 'from-rose-100 to-orange-50 text-rose-700',
  indigo: 'from-indigo-100 to-slate-100 text-indigo-700',
};

function CategoryIcon({ category }: { category: ActivityType }) {
  switch (category) {
    case 'Cà phê':
      return <Coffee className="w-8 h-8" aria-hidden="true" />;
    case 'Vui chơi':
      return <Gamepad2 className="w-8 h-8" aria-hidden="true" />;
    case 'Dã ngoại/khác':
      return <Compass className="w-8 h-8" aria-hidden="true" />;
    default:
      return <UtensilsCrossed className="w-8 h-8" aria-hidden="true" />;
  }
}

export function PlaceImage({ place, className = '' }: PlaceImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !place.imageUrl) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br p-4 text-center ${TONE_CLASSES[place.fallbackTone]} ${className}`}
      >
        <CategoryIcon category={place.category} />
        <p className="text-sm font-semibold leading-snug line-clamp-2">{place.name}</p>
        <p className="text-xs opacity-80">{place.area}</p>
      </div>
    );
  }

  return (
    <img
      src={place.imageUrl}
      alt={`${place.name} tại ${place.area}`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
      loading="lazy"
    />
  );
}
