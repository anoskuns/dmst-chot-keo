import { buildGoogleMapsSearchUrl } from '../data/demoData';
import { isSafeTikTokEmbedUrl } from '../lib/mediaValidation';
import { getSupabaseClient, isSafeHttpUrl, isSupabaseConfigured } from '../lib/supabase';
import { AnalyticsEventType } from '../types/admin';
import { ActivityType, PlaceOption, PlaceRealVideo } from '../types/room';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SESSION_KEY = 'chotkeo_analytics_session_v1';
const CATALOG_CACHE_TTL_MS = 60_000;

export interface PublicAreaOption {
  id: string;
  name: string;
  slug: string;
}

export interface PublicCatalogData {
  areas: PublicAreaOption[];
  places: PlaceOption[];
  fetchedAt: number;
}

interface RawPublicPlace {
  id: string;
  name: string;
  short_description: string;
  description: string;
  address: string;
  area_id: string | null;
  google_maps_url: string;
  min_price: number;
  max_price: number;
  price_unit: string;
  price_note: string;
  thumbnail_url: string;
  areas: { name: string; slug: string } | { name: string; slug: string }[] | null;
  place_categories:
    | { categories: { name: string; slug: string } | { name: string; slug: string }[] | null }[]
    | null;
  place_tags: { tags: { name: string } | { name: string }[] | null }[] | null;
  place_images: { image_url: string; is_thumbnail: boolean; display_order: number }[] | null;
  place_videos:
    | {
        id: string;
        title: string;
        source_type: 'tiktok' | 'uploaded';
        source_url: string;
        embed_url: string;
        thumbnail_url: string;
        aspect_ratio: 'landscape' | 'portrait' | 'square';
        description: string;
        display_order: number;
        status: string;
      }[]
    | null;
}

let cachedCatalog: PublicCatalogData | null = null;
let inFlightCatalogPromise: Promise<PublicCatalogData | null> | null = null;

function mapCategoryToActivityType(categoryNames: string[]): ActivityType {
  for (const raw of categoryNames) {
    const lower = raw.toLowerCase();
    if (lower.includes('cà phê') || lower.includes('cafe') || lower.includes('trà')) {
      return 'Cà phê';
    }
    if (
      lower.includes('vui chơi') ||
      lower.includes('boardgame') ||
      lower.includes('giải trí') ||
      lower.includes('karaoke')
    ) {
      return 'Vui chơi';
    }
    if (
      lower.includes('dã ngoại') ||
      lower.includes('picnic') ||
      lower.includes('camping') ||
      lower.includes('khác')
    ) {
      return 'Dã ngoại/khác';
    }
    if (lower.includes('ăn uống') || lower.includes('ẩm thực') || lower.includes('quán ăn')) {
      return 'Ăn uống';
    }
  }
  return 'Ăn uống';
}

function pickFallbackTone(category: ActivityType): PlaceOption['fallbackTone'] {
  switch (category) {
    case 'Cà phê':
      return 'emerald';
    case 'Vui chơi':
      return 'indigo';
    case 'Dã ngoại/khác':
      return 'sky';
    default:
      return 'orange';
  }
}

function normalizeVietnameseText(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function mapRawPlaceToOption(row: RawPublicPlace): PlaceOption {
  const areaObj = Array.isArray(row.areas) ? row.areas[0] : row.areas;
  const areaName = areaObj?.name || row.address || 'TP.HCM';

  const catNames = (row.place_categories ?? [])
    .map((pc) => {
      const c = Array.isArray(pc.categories) ? pc.categories[0] : pc.categories;
      return c?.name || '';
    })
    .filter(Boolean);

  const category = mapCategoryToActivityType(catNames);

  const tagNames = (row.place_tags ?? [])
    .map((pt) => {
      const t = Array.isArray(pt.tags) ? pt.tags[0] : pt.tags;
      return t?.name || '';
    })
    .filter(Boolean);

  const sortedImages = [...(row.place_images ?? [])]
    .filter((img) => Boolean(img.image_url) && isSafeHttpUrl(img.image_url))
    .sort((a, b) => {
      if (a.is_thumbnail !== b.is_thumbnail) return a.is_thumbnail ? -1 : 1;
      return (a.display_order ?? 0) - (b.display_order ?? 0);
    })
    .map((img) => img.image_url);

  const primaryImage =
    (row.thumbnail_url && isSafeHttpUrl(row.thumbnail_url) ? row.thumbnail_url : '') ||
    sortedImages[0] ||
    '';

  const galleryImages = primaryImage
    ? [primaryImage, ...sortedImages.filter((u) => u !== primaryImage)]
    : sortedImages;

  const realVideos: PlaceRealVideo[] = [...(row.place_videos ?? [])]
    .filter((v) => v.status === 'published')
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
    .map((v) => ({
      id: v.id,
      title: v.title,
      sourceType: v.source_type,
      sourceUrl: isSafeHttpUrl(v.source_url) ? v.source_url : '',
      embedUrl: isSafeTikTokEmbedUrl(v.embed_url) ? v.embed_url : '',
      thumbnailUrl: isSafeHttpUrl(v.thumbnail_url) ? v.thumbnail_url : '',
      aspectRatio: v.aspect_ratio || 'portrait',
      description: v.description || '',
    }))
    .filter((v) => Boolean(v.sourceUrl || v.embedUrl));

  const minPrice = Math.max(0, Number(row.min_price) || 0);
  const maxPrice = Math.max(minPrice, Number(row.max_price) || minPrice);

  const safeMapsUrl =
    row.google_maps_url && isSafeHttpUrl(row.google_maps_url)
      ? row.google_maps_url
      : buildGoogleMapsSearchUrl(row.name, row.address || areaName);

  const summaryText = row.short_description || row.description || `Địa điểm nổi bật tại ${areaName}.`;
  const firstVideo = realVideos[0];

  return {
    id: row.id,
    supabasePlaceId: row.id,
    name: row.name,
    category,
    area: row.address ? `${areaName} · ${row.address}` : areaName,
    priceMin: minPrice,
    priceMax: maxPrice,
    description: summaryText,
    highlight: row.price_note || (catNames.length > 0 ? catNames.join(' · ') : areaName),
    tags: tagNames.length > 0 ? tagNames : catNames.length > 0 ? catNames : [category],
    googleMapsUrl: safeMapsUrl,
    imageUrl: primaryImage,
    galleryImages,
    realVideos,
    fallbackTone: pickFallbackTone(category),
    videoReview: {
      creatorHandle: '@chotkeo.review',
      durationSec: 18,
      viewsLabel: firstVideo ? 'Video thực tế' : 'Gợi ý Chốt Kèo',
      hookTitle: firstVideo?.title || `Khám phá ${row.name}`,
      captions: [
        summaryText,
        row.address ? `Địa chỉ: ${row.address}` : `Khu vực ${areaName}, tiện tụ tập cùng hội bạn.`,
        row.price_note || `Mức giá tham khảo khoảng ${Math.round((minPrice + maxPrice) / 2000)}k/người.`,
      ],
    },
  };
}

/**
 * Fetches published places + active areas from Supabase for the User Web App.
 * Returns null gracefully if Supabase is not configured or unreachable.
 */
export async function fetchPublicCatalog(forceRefresh = false): Promise<PublicCatalogData | null> {
  if (!isSupabaseConfigured) return null;
  if (
    !forceRefresh &&
    cachedCatalog &&
    Date.now() - cachedCatalog.fetchedAt < CATALOG_CACHE_TTL_MS
  ) {
    return cachedCatalog;
  }

  if (inFlightCatalogPromise) return inFlightCatalogPromise;

  inFlightCatalogPromise = (async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return null;

    try {
      const [areasRes, placesRes] = await Promise.all([
        supabase
          .from('areas')
          .select('id, name, slug')
          .eq('is_active', true)
          .order('display_order', { ascending: true })
          .order('name', { ascending: true }),
        supabase
          .from('places')
          .select(
            'id, name, short_description, description, address, area_id, google_maps_url, min_price, max_price, price_unit, price_note, thumbnail_url, areas(name, slug), place_categories(categories(name, slug)), place_tags(tags(name)), place_images(image_url, is_thumbnail, display_order), place_videos(id, title, source_type, source_url, embed_url, thumbnail_url, aspect_ratio, description, display_order, status)'
          )
          .eq('status', 'published')
          .order('updated_at', { ascending: false }),
      ]);

      if (areasRes.error || placesRes.error) {
        return cachedCatalog;
      }

      const areas = (areasRes.data ?? []) as PublicAreaOption[];
      const places = ((placesRes.data ?? []) as unknown as RawPublicPlace[]).map(
        mapRawPlaceToOption
      );

      cachedCatalog = {
        areas,
        places,
        fetchedAt: Date.now(),
      };
      return cachedCatalog;
    } catch {
      return cachedCatalog;
    } finally {
      inFlightCatalogPromise = null;
    }
  })();

  return inFlightCatalogPromise;
}

/**
 * Matches published Supabase places by area and selected activities.
 * Prioritizes exact area + activity matches, then activity matches.
 */
export function selectCatalogPlacesForRoom(
  catalogPlaces: PlaceOption[],
  area: string,
  activities: ActivityType[],
  maxCount = 12,
  priceTier: 'all' | 'budget' | 'mid' | 'premium' = 'all'
): PlaceOption[] {
  if (catalogPlaces.length === 0) return [];
  const normArea = normalizeVietnameseText(area);
  const selectedSet = new Set(activities);

  const matchesPriceTier = (place: PlaceOption): boolean => {
    if (priceTier === 'all') return true;
    if (priceTier === 'budget') return place.priceMin <= 100_000;
    if (priceTier === 'mid') return place.priceMin <= 250_000 && place.priceMax >= 80_000;
    if (priceTier === 'premium') return place.priceMax >= 200_000;
    return true;
  };

  const scored = catalogPlaces.map((place) => {
    const normPlaceArea = normalizeVietnameseText(place.area);
    const areaMatch =
      normArea.length > 0 &&
      (normPlaceArea.includes(normArea) || normArea.includes(normPlaceArea.split('·')[0].trim()));
    const activityMatch = selectedSet.size === 0 || selectedSet.has(place.category);
    const priceMatch = matchesPriceTier(place);

    let score = 0;
    if (areaMatch) score += 50;
    if (activityMatch) score += 30;
    if (priceTier !== 'all' && priceMatch) score += 25;
    if ((place.realVideos?.length ?? 0) > 0) score += 10;
    if (place.imageUrl) score += 5;

    return { place, areaMatch, activityMatch, priceMatch, score };
  });

  // Prefer places matching at least area or activity; prioritize exact priceTier matches when selected
  const relevant = scored
    .filter((item) => item.areaMatch || item.activityMatch)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxCount)
    .map((item) => item.place);

  return relevant;
}

export function selectCatalogPlacesForSolo(
  catalogPlaces: PlaceOption[],
  params: {
    desire: string;
    area: string;
    activities: ActivityType[];
    maxBudgetVnd: number;
  },
  maxCount = 12
): PlaceOption[] {
  if (catalogPlaces.length === 0) return [];
  const normArea = normalizeVietnameseText(params.area);
  const normDesire = normalizeVietnameseText(params.desire);
  const desireTokens = normDesire.split(/\s+/).filter((t) => t.length >= 2);
  const selectedSet = new Set(params.activities);

  const scored = catalogPlaces.map((place) => {
    const normPlaceArea = normalizeVietnameseText(place.area);
    const haystack = normalizeVietnameseText(
      `${place.name} ${place.description} ${place.tags.join(' ')} ${place.category}`
    );

    const areaMatch = normArea.length > 0 && normPlaceArea.includes(normArea);
    const activityMatch = selectedSet.size === 0 || selectedSet.has(place.category);
    const desireHits = desireTokens.filter((token) => haystack.includes(token)).length;
    const budgetMatch = place.priceMin <= params.maxBudgetVnd;

    let score = 0;
    if (areaMatch) score += 45;
    if (activityMatch) score += 25;
    score += desireHits * 20;
    if (budgetMatch) score += 15;
    if ((place.realVideos?.length ?? 0) > 0) score += 10;

    return { place, matched: areaMatch || activityMatch || desireHits > 0, score };
  });

  return scored
    .filter((item) => item.matched)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxCount)
    .map((item) => item.place);
}

/* ==================== PUBLIC ANALYTICS TRACKING ==================== */

const sentEventKeys = new Set<string>();

function getAnalyticsSessionId(): string {
  if (typeof window === 'undefined') return 'server';
  try {
    let existing = window.sessionStorage.getItem(SESSION_KEY);
    if (!existing) {
      existing =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `sess_${crypto.randomUUID()}`
          : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem(SESSION_KEY, existing);
    }
    return existing.slice(0, 128);
  } catch {
    return `sess_${Date.now()}`;
  }
}

/**
 * Records a real interaction event into public.place_analytics.
 * Only tracks published Supabase UUID places; deduplicates within the session to avoid noisy double-counts.
 */
export function trackPlaceAnalyticsEvent(params: {
  placeId?: string | null;
  eventType: AnalyticsEventType;
  roomId?: string | null;
}): void {
  if (!isSupabaseConfigured) return;
  const placeId = (params.placeId ?? '').trim();
  if (!UUID_REGEX.test(placeId)) return;

  const supabase = getSupabaseClient();
  if (!supabase) return;

  const sessionId = getAnalyticsSessionId();
  const roomId = params.roomId ? params.roomId.trim().slice(0, 64) : null;

  // Deduplicate impressions and map opens per session/room/place
  if (params.eventType === 'place_impression' || params.eventType === 'place_open_map') {
    const dedupKey = `${sessionId}|${roomId ?? 'solo'}|${placeId}|${params.eventType}`;
    if (sentEventKeys.has(dedupKey)) return;
    sentEventKeys.add(dedupKey);
  }

  void supabase
    .from('place_analytics')
    .insert({
      place_id: placeId,
      event_type: params.eventType,
      room_id: roomId,
      session_id: sessionId,
    })
    .then(() => {
      // Fire-and-forget telemetry
    });
}
