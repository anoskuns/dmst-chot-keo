import { buildGoogleMapsSearchUrl } from '../data/demoData';
import { getTikTokPlayerUrl, isSafeTikTokEmbedUrl } from '../lib/mediaValidation';
import { getSupabaseClient, isSafeHttpUrl, isSupabaseConfigured } from '../lib/supabase';
import { AnalyticsEventType } from '../types/admin';
import { ActivityType, PlaceOption, PlaceRealVideo, RoomPriceTier } from '../types/room';
import { rankPlacesForRoom, RoomRankingResult } from '../utils/placeRanking';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SESSION_KEY = 'chotkeo_analytics_session_v1';
const CATALOG_STORAGE_KEY = 'chotkeo_public_catalog_v1';
const CATALOG_CACHE_TTL_MS = 3 * 60_000; // 3 minutes fresh cache
const CATALOG_MAX_STALE_MS = 15 * 60_000; // 15 minutes fallback if network/Supabase busy

export interface PublicAreaOption {
  id: string;
  name: string;
  slug: string;
}

export interface PublicCategoryOption {
  id: string;
  name: string;
  slug: string;
  parent_id?: string | null;
  synonyms?: string[];
}

export interface PublicTagOption {
  id: string;
  name: string;
  slug: string;
  tag_group?: 'group_size' | 'budget' | 'utility';
}

export interface PublicCatalogData {
  areas: PublicAreaOption[];
  categories: PublicCategoryOption[];
  tags: PublicTagOption[];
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
  price_range?: string;
  capacity_note?: string;
  is_featured?: boolean;
  search_keywords?: string;
  thumbnail_url: string;
  areas: { name: string; slug: string } | { name: string; slug: string }[] | null;
  place_categories:
    | { categories: { id?: string; name: string; slug: string; parent_id?: string | null } | { id?: string; name: string; slug: string; parent_id?: string | null }[] | null }[]
    | null;
  place_tags: { tags: { name: string; slug?: string } | { name: string; slug?: string }[] | null }[] | null;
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

function readPersistedCatalog(): PublicCatalogData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CATALOG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PublicCatalogData>;
    if (
      !parsed ||
      !Array.isArray(parsed.places) ||
      !Array.isArray(parsed.areas) ||
      typeof parsed.fetchedAt !== 'number'
    ) {
      return null;
    }
    if (Date.now() - parsed.fetchedAt > CATALOG_MAX_STALE_MS) {
      return null;
    }
    return {
      areas: parsed.areas,
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      tags: Array.isArray(parsed.tags) ? parsed.tags : [],
      places: parsed.places,
      fetchedAt: parsed.fetchedAt,
    };
  } catch {
    return null;
  }
}

function writePersistedCatalog(data: PublicCatalogData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota issues in private browsing modes
  }
}

/**
 * Clears the cached public catalog so newly published/edited places from Admin
 * appear immediately when creating rooms or browsing Solo mode.
 */
export function invalidatePublicCatalogCache(): void {
  cachedCatalog = null;
  inFlightCatalogPromise = null;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(CATALOG_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}

function mapCategoryToActivityType(categoryNames: string[]): ActivityType {
  for (const raw of categoryNames) {
    const lower = raw.toLowerCase();
    if (
      lower.includes('cà phê') ||
      lower.includes('cafe') ||
      lower.includes('coffee') ||
      lower.includes('trà') ||
      lower.includes('tea') ||
      lower.includes('matcha') ||
      lower.includes('bakery') ||
      lower.includes('bánh ngọt') ||
      lower.includes('rooftop')
    ) {
      return 'Cà phê';
    }
    if (
      lower.includes('vui chơi') ||
      lower.includes('boardgame') ||
      lower.includes('giải trí') ||
      lower.includes('karaoke') ||
      lower.includes('bar') ||
      lower.includes('pub') ||
      lower.includes('lounge') ||
      lower.includes('bida') ||
      lower.includes('billiard') ||
      lower.includes('bowling') ||
      lower.includes('workshop') ||
      lower.includes('cinema') ||
      lower.includes('rạp') ||
      lower.includes('phim') ||
      lower.includes('escape') ||
      lower.includes('check-in') ||
      lower.includes('photobooth')
    ) {
      return 'Vui chơi';
    }
    if (
      lower.includes('dã ngoại') ||
      lower.includes('picnic') ||
      lower.includes('camping') ||
      lower.includes('cắm trại') ||
      lower.includes('du lịch') ||
      lower.includes('biển') ||
      lower.includes('núi') ||
      lower.includes('công viên') ||
      lower.includes('trekking') ||
      lower.includes('khác')
    ) {
      return 'Dã ngoại/khác';
    }
    if (
      lower.includes('ăn uống') ||
      lower.includes('ẩm thực') ||
      lower.includes('quán ăn') ||
      lower.includes('nhà hàng') ||
      lower.includes('bbq') ||
      lower.includes('nướng') ||
      lower.includes('lẩu') ||
      lower.includes('ốc') ||
      lower.includes('hải sản') ||
      lower.includes('buffet') ||
      lower.includes('bistro') ||
      lower.includes('ăn vặt')
    ) {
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
  const areaSlug = areaObj?.slug || '';

  const catEntries = (row.place_categories ?? [])
    .map((pc) => (Array.isArray(pc.categories) ? pc.categories[0] : pc.categories))
    .filter((c): c is { id?: string; name: string; slug: string; parent_id?: string | null } =>
      Boolean(c && c.name)
    );
  const catNames = catEntries.map((c) => c.name);
  const catSlugs = catEntries.map((c) => c.slug).filter(Boolean);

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
    .map((v) => {
      const safeSourceUrl = isSafeHttpUrl(v.source_url) ? v.source_url : '';
      const upgradedTikTokPlayerUrl =
        v.source_type === 'tiktok' ? getTikTokPlayerUrl(v.embed_url, safeSourceUrl) : '';
      const safeEmbedUrl = upgradedTikTokPlayerUrl
        ? upgradedTikTokPlayerUrl
        : isSafeTikTokEmbedUrl(v.embed_url)
          ? v.embed_url
          : '';
      return {
        id: v.id,
        title: v.title,
        sourceType: v.source_type,
        sourceUrl: safeSourceUrl,
        embedUrl: safeEmbedUrl,
        thumbnailUrl: isSafeHttpUrl(v.thumbnail_url) ? v.thumbnail_url : '',
        aspectRatio: v.aspect_ratio || 'portrait',
        description: v.description || '',
      };
    })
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
    category: catNames[0] || category,
    categoryNames: catNames.length > 0 ? catNames : [category],
    categorySlugs: catSlugs,
    area: row.address ? `${areaName} · ${row.address}` : areaName,
    areaSlug,
    priceMin: minPrice,
    priceMax: maxPrice,
    priceRange: row.price_range || '',
    capacityNote: row.capacity_note || '',
    isFeatured: Boolean(row.is_featured),
    searchKeywords: row.search_keywords || '',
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

async function fetchCatalogFromEdgeApi(bypassCache = false): Promise<PublicCatalogData | null> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return null;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 7000);
  try {
    const endpoint = bypassCache ? `/api/public-catalog?v=${Date.now()}` : '/api/public-catalog';
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as {
      ok?: boolean;
      areas?: PublicAreaOption[];
      categories?: PublicCategoryOption[];
      tags?: PublicTagOption[];
      places?: RawPublicPlace[];
    };
    if (!payload?.ok || !Array.isArray(payload.places) || !Array.isArray(payload.areas)) {
      return null;
    }
    return {
      areas: payload.areas,
      categories: Array.isArray(payload.categories) ? payload.categories : [],
      tags: Array.isArray(payload.tags) ? payload.tags : [],
      places: payload.places.map(mapRawPlaceToOption),
      fetchedAt: Date.now(),
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Fetches published places + active areas via Vercel Edge CDN cache first,
 * falling back to direct Supabase only if the edge endpoint is unavailable.
 * Persists a 3-minute localStorage cache to shield Supabase Free tier from traffic spikes.
 */
export async function fetchPublicCatalog(forceRefresh = false): Promise<PublicCatalogData | null> {
  if (!cachedCatalog) {
    cachedCatalog = readPersistedCatalog();
  }

  if (
    !forceRefresh &&
    cachedCatalog &&
    Date.now() - cachedCatalog.fetchedAt < CATALOG_CACHE_TTL_MS
  ) {
    return cachedCatalog;
  }

  if (!forceRefresh && inFlightCatalogPromise) return inFlightCatalogPromise;

  inFlightCatalogPromise = (async () => {
    try {
      // Primary path: Vercel Edge-cached API (s-maxage=300) so hundreds of concurrent users
      // hit CDN memory instead of Supabase Postgres directly.
      const edgeCatalog = await fetchCatalogFromEdgeApi(forceRefresh);
      if (edgeCatalog) {
        cachedCatalog = edgeCatalog;
        writePersistedCatalog(edgeCatalog);
        return cachedCatalog;
      }

      if (!isSupabaseConfigured) return cachedCatalog;
      const supabase = getSupabaseClient();
      if (!supabase) return cachedCatalog;

      const [areasRes, categoriesResExt, tagsResExt, placesResExt] = await Promise.all([
        supabase
          .from('areas')
          .select('id, name, slug')
          .eq('is_active', true)
          .order('display_order', { ascending: true })
          .order('name', { ascending: true }),
        supabase
          .from('categories')
          .select('id, name, slug, parent_id, synonyms')
          .eq('is_active', true)
          .order('display_order', { ascending: true })
          .order('name', { ascending: true }),
        supabase
          .from('tags')
          .select('id, name, slug, tag_group')
          .order('name', { ascending: true }),
        supabase
          .from('places')
          .select(
            'id, name, short_description, description, address, area_id, google_maps_url, min_price, max_price, price_unit, price_note, price_range, capacity_note, is_featured, search_keywords, thumbnail_url, areas(name, slug), place_categories(categories(id, name, slug, parent_id)), place_tags(tags(name, slug)), place_images(image_url, is_thumbnail, display_order), place_videos(id, title, source_type, source_url, embed_url, thumbnail_url, aspect_ratio, description, display_order, status)'
          )
          .eq('status', 'published')
          .order('is_featured', { ascending: false })
          .order('updated_at', { ascending: false }),
      ]);

      const categoriesRes = categoriesResExt.error
        ? await supabase
            .from('categories')
            .select('id, name, slug')
            .eq('is_active', true)
            .order('display_order', { ascending: true })
            .order('name', { ascending: true })
        : categoriesResExt;

      const tagsRes = tagsResExt.error
        ? await supabase.from('tags').select('id, name, slug').order('name', { ascending: true })
        : tagsResExt;

      const placesRes = placesResExt.error
        ? await supabase
            .from('places')
            .select(
              'id, name, short_description, description, address, area_id, google_maps_url, min_price, max_price, price_unit, price_note, thumbnail_url, areas(name, slug), place_categories(categories(name, slug)), place_tags(tags(name)), place_images(image_url, is_thumbnail, display_order), place_videos(id, title, source_type, source_url, embed_url, thumbnail_url, aspect_ratio, description, display_order, status)'
            )
            .eq('status', 'published')
            .order('updated_at', { ascending: false })
        : placesResExt;

      if (areasRes.error || placesRes.error) {
        return cachedCatalog;
      }

      const areas = (areasRes.data ?? []) as PublicAreaOption[];
      const categories = categoriesRes.error
        ? []
        : ((categoriesRes.data ?? []) as PublicCategoryOption[]);
      const tags = tagsRes.error ? [] : ((tagsRes.data ?? []) as PublicTagOption[]);
      const places = ((placesRes.data ?? []) as unknown as RawPublicPlace[]).map(
        mapRawPlaceToOption
      );

      cachedCatalog = {
        areas,
        categories,
        tags,
        places,
        fetchedAt: Date.now(),
      };
      writePersistedCatalog(cachedCatalog);
      return cachedCatalog;
    } catch {
      return cachedCatalog;
    } finally {
      inFlightCatalogPromise = null;
    }
  })();

  return inFlightCatalogPromise;
}

function matchesRoomPriceTier(
  place: PlaceOption,
  priceTier: RoomPriceTier,
  customMaxPriceVnd?: number | null
): boolean {
  if (priceTier === 'all') return true;
  if (priceTier === 'custom') {
    if (!customMaxPriceVnd || customMaxPriceVnd <= 0) return true;
    return place.priceMin <= customMaxPriceVnd;
  }
  if (priceTier === 'under_50k') return place.priceMin <= 50_000;
  if (priceTier === '50k_150k') return place.priceMin <= 150_000 && place.priceMax >= 40_000;
  if (priceTier === '150k_300k') return place.priceMin <= 300_000 && place.priceMax >= 120_000;
  if (priceTier === '300k_500k') return place.priceMin <= 500_000 && place.priceMax >= 250_000;
  if (priceTier === 'over_500k') return place.priceMax >= 500_000;
  // Legacy tier support
  if (priceTier === 'budget') return place.priceMin <= 100_000;
  if (priceTier === 'mid') return place.priceMin <= 250_000 && place.priceMax >= 80_000;
  if (priceTier === 'premium') return place.priceMax >= 200_000;
  return true;
}

function matchesSelectedCategories(place: PlaceOption, selectedCategories: ActivityType[]): boolean {
  if (selectedCategories.length === 0) return true;
  const selectedNorm = selectedCategories.map(normalizeVietnameseText);
  const placeCats = [
    ...(place.categoryNames ?? []),
    place.category,
    mapCategoryToActivityType(place.categoryNames ?? [place.category]),
  ].map(normalizeVietnameseText);

  return selectedNorm.some((sel) =>
    placeCats.some((pc) => pc === sel || pc.includes(sel) || sel.includes(pc))
  );
}

function countMatchedTags(place: PlaceOption, selectedTags: string[]): number {
  if (selectedTags.length === 0) return 0;
  const placeTagNorm = (place.tags ?? []).map(normalizeVietnameseText);
  const placeHaystack = normalizeVietnameseText(
    `${place.name} ${place.description} ${(place.categoryNames ?? []).join(' ')}`
  );
  let hits = 0;
  for (const tag of selectedTags) {
    const normTag = normalizeVietnameseText(tag);
    if (
      placeTagNorm.some((pt) => pt === normTag || pt.includes(normTag) || normTag.includes(pt)) ||
      placeHaystack.includes(normTag)
    ) {
      hits += 1;
    }
  }
  return hits;
}

/**
 * Strict-first catalog matcher for rooms.
 * Respects room title intent (e.g. "Ăn lẩu") + Area AND Category/Sub-Category so off-topic
 * places (e.g. Đà Lạt or trà sữa) never leak into a specific dish deck.
 */
export function rankCatalogPlacesForRoom(
  catalogPlaces: PlaceOption[],
  params: {
    title?: string;
    area: string;
    activities: ActivityType[];
    selectedSubCategories?: string[];
    selectedTags?: string[];
    priceTier?: RoomPriceTier;
    customMaxPriceVnd?: number | null;
    catalog?: PublicCatalogData | null;
    maxCount?: number;
  }
): RoomRankingResult {
  return rankPlacesForRoom(catalogPlaces, {
    title: params.title,
    area: params.area,
    activities: params.activities,
    selectedSubCategories: params.selectedSubCategories,
    selectedTags: params.selectedTags,
    priceTier: params.priceTier,
    customMaxPriceVnd: params.customMaxPriceVnd,
    catalogAreas: params.catalog?.areas ?? cachedCatalog?.areas ?? [],
    catalogCategories: params.catalog?.categories ?? cachedCatalog?.categories ?? [],
    catalogTags: params.catalog?.tags ?? cachedCatalog?.tags ?? [],
    maxCount: params.maxCount,
  });
}

/**
 * Matches published Supabase places by area, dynamic Admin categories, title intent, tags, and price tier.
 * Returns strictly matched places up to the Firestore-safe cap (default 60).
 */
export function selectCatalogPlacesForRoom(
  catalogPlaces: PlaceOption[],
  area: string,
  activities: ActivityType[],
  maxCount = 60,
  priceTier: RoomPriceTier = 'all',
  selectedTags: string[] = [],
  customMaxPriceVnd: number | null = null,
  roomTitle = ''
): PlaceOption[] {
  const result = rankCatalogPlacesForRoom(catalogPlaces, {
    title: roomTitle,
    area,
    activities,
    selectedTags,
    priceTier,
    customMaxPriceVnd,
    maxCount,
  });
  return result.primaryPlaces;
}

export function selectCatalogPlacesForSolo(
  catalogPlaces: PlaceOption[],
  params: {
    desire: string;
    area: string;
    activities: ActivityType[];
    tags?: string[];
    maxBudgetVnd: number;
  },
  maxCount = Number.POSITIVE_INFINITY
): PlaceOption[] {
  if (catalogPlaces.length === 0) return [];
  const areaTokens = params.area
    .split(/[·,]/)
    .map((part) => normalizeVietnameseText(part))
    .filter((token) => token.length > 0);
  const normDesire = normalizeVietnameseText(params.desire);
  const desireTokens = normDesire.split(/\s+/).filter((t) => t.length >= 2);
  const selectedTags = params.tags ?? [];

  const scored = catalogPlaces.map((place) => {
    const normPlaceArea = normalizeVietnameseText(place.area);
    const areaPrefix = normPlaceArea.split('·')[0].trim();
    const haystack = normalizeVietnameseText(
      `${place.name} ${place.description} ${place.tags.join(' ')} ${(place.categoryNames ?? []).join(' ')} ${place.category}`
    );

    const areaMatch =
      areaTokens.length > 0 &&
      areaTokens.some(
        (token) =>
          normPlaceArea.includes(token) || (areaPrefix.length > 0 && token.includes(areaPrefix))
      );
    const activityMatch = matchesSelectedCategories(place, params.activities);
    const tagHits = countMatchedTags(place, selectedTags);
    const desireHits = desireTokens.filter((token) => haystack.includes(token)).length;
    const budgetMatch = place.priceMin <= params.maxBudgetVnd;

    let score = 0;
    if (areaMatch) score += 45;
    if (activityMatch) score += 30;
    score += tagHits * 25;
    score += desireHits * 20;
    if (budgetMatch) score += 15;
    if ((place.realVideos?.length ?? 0) > 0) score += 10;

    return {
      place,
      matched: areaMatch || activityMatch || tagHits > 0 || desireHits > 0,
      score,
    };
  });

  const sorted = scored.filter((item) => item.matched).sort((a, b) => b.score - a.score);
  return (Number.isFinite(maxCount) ? sorted.slice(0, maxCount) : sorted).map(
    (item) => item.place
  );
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
