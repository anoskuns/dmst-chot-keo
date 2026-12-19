import {
  ALL_SUB_CATEGORIES,
  AREA_OPTIONS,
  CATEGORY_OPTIONS,
  normalizeVietnameseText,
  PriceRangeCode,
  SYNONYM_MAP,
} from '../constants/placeTaxonomy';
import { ActivityType, GroupPreferenceVote, PlaceOption, RoomPriceTier } from '../types/room';

export interface CatalogAreaLike {
  id: string;
  name: string;
  slug: string;
}

export interface CatalogCategoryLike {
  id: string;
  name: string;
  slug: string;
  parent_id?: string | null;
  synonyms?: string[];
}

export interface CatalogTagLike {
  id: string;
  name: string;
  slug: string;
  tag_group?: string;
}

export interface ExtractedTitleIntent {
  detectedAreaSlugs: string[];
  detectedAreaNames: string[];
  detectedParentSlugs: string[];
  detectedSubSlugs: string[];
  detectedCategoryNames: string[];
  detectedTagSlugs: string[];
  detectedPriceRange: PriceRangeCode | '';
}

export interface RoomRankingResult {
  primaryPlaces: PlaceOption[];
  expandedPlaces: PlaceOption[];
  isLowInventory: boolean;
  detectedIntent: ExtractedTitleIntent;
}

function normalizeKeepAccents(text: string): string {
  return (text || '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s/_-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasVietnameseDiacritics(text: string): boolean {
  return /[\u00C0-\u024F\u1EA0-\u1EF9]/.test(text);
}

function containsWholePhrase(haystackNorm: string, phraseNorm: string): boolean {
  if (!haystackNorm || !phraseNorm) return false;
  if (haystackNorm === phraseNorm) return true;
  const paddedHaystack = ` ${haystackNorm} `;
  const paddedPhrase = ` ${phraseNorm} `;
  return paddedHaystack.includes(paddedPhrase);
}

function matchesAnySynonym(haystackNorm: string, phrases: string[]): boolean {
  for (const raw of phrases) {
    const norm = normalizeVietnameseText(raw);
    if (!norm || norm.length < 2) continue;
    if (containsWholePhrase(haystackNorm, norm)) return true;
  }
  return false;
}

const FOOD_AFTER_DI_AN_GUARD = [
  'lau', 'nuong', 'buffet', 'vat', 'com', 'bun', 'pho', 'oc', 'chay', 'trua',
  'toi', 'khuya', 'sang', 'gi', 'uong', 'cafe', 'ca phe', 'tra sua', 'kem',
  'che', 'sushi', 'pizza', 'ramen', 'mi', 'bbq', 'thit', 'hai san', 'nhau',
  'choi', 'uong', 'ga', 'bo', 'heo', 'banh', 'do an', 'quan',
];

function isAmbiguousDiAnFoodPhrase(normText: string): boolean {
  const m = normText.match(/\bdi an\s+([a-z0-9]+(?:\s+[a-z0-9]+)?)/);
  if (!m) return false;
  const after = m[1];
  return FOOD_AFTER_DI_AN_GUARD.some((w) => after === w || after.startsWith(`${w} `));
}

function matchesAreaIntentPhrase(
  rawText: string,
  normText: string,
  accentedText: string,
  candidates: string[]
): boolean {
  const inputHasAccents = hasVietnameseDiacritics(rawText);
  for (const raw of candidates) {
    const candAccented = normalizeKeepAccents(raw);
    const candNorm = normalizeVietnameseText(raw);
    if (!candNorm || candNorm.length < 2) continue;

    // For collision-prone Vietnamese area names like "Dĩ An" vs "đi ăn":
    // always require exact accented match when user typed Vietnamese diacritics.
    if (candNorm === 'di an') {
      if (inputHasAccents) {
        if (containsWholePhrase(accentedText, 'dĩ an')) return true;
        continue;
      }
      if (isAmbiguousDiAnFoodPhrase(normText)) continue;
      if (containsWholePhrase(normText, 'di an')) return true;
      continue;
    }

    if (inputHasAccents && hasVietnameseDiacritics(raw)) {
      if (containsWholePhrase(accentedText, candAccented)) return true;
      continue;
    }

    if (containsWholePhrase(normText, candNorm)) return true;
  }
  return false;
}

/**
 * Pure client-side NLP-lite intent extractor (zero external API calls).
 * Parses a Vietnamese room title or Admin place description into matching Areas,
 * Tier-1/Tier-2 Categories, Context Tags, and Price Range.
 */
export function extractIntentFromTitle(
  text: string,
  catalogAreas: CatalogAreaLike[] = [],
  catalogCategories: CatalogCategoryLike[] = [],
  catalogTags: CatalogTagLike[] = []
): ExtractedTitleIntent {
  const normText = normalizeVietnameseText(text);
  const accentedText = normalizeKeepAccents(text);
  const detectedAreaSlugs = new Set<string>();
  const detectedAreaNames = new Set<string>();
  const detectedParentSlugs = new Set<string>();
  const detectedSubSlugs = new Set<string>();
  const detectedCategoryNames = new Set<string>();
  const detectedTagSlugs = new Set<string>();
  let detectedPriceRange: PriceRangeCode | '' = '';

  if (!normText) {
    return {
      detectedAreaSlugs: [],
      detectedAreaNames: [],
      detectedParentSlugs: [],
      detectedSubSlugs: [],
      detectedCategoryNames: [],
      detectedTagSlugs: [],
      detectedPriceRange: '',
    };
  }

  // 1. Detect Areas (live Supabase areas + default AREA_OPTIONS)
  // Accent-aware matching prevents "đi ăn lẩu" from falsely matching "Dĩ An".
  for (const area of catalogAreas) {
    const baseSynonyms = SYNONYM_MAP[area.slug] ?? [];
    if (
      matchesAreaIntentPhrase(text, normText, accentedText, [
        area.name,
        area.slug.replace(/_/g, ' '),
        ...baseSynonyms,
      ])
    ) {
      detectedAreaSlugs.add(area.slug);
      detectedAreaNames.add(area.name);
    }
  }
  if (detectedAreaSlugs.size === 0) {
    for (const area of AREA_OPTIONS) {
      if (matchesAreaIntentPhrase(text, normText, accentedText, [area.label, ...area.synonyms])) {
        detectedAreaSlugs.add(area.slug);
        detectedAreaNames.add(area.label);
      }
    }
  }

  // 2. Detect Tier-2 Sub-categories first (highest specificity: e.g. "lẩu", "trà sữa", "karaoke")
  const liveCategoryBySlug = new Map(catalogCategories.map((c) => [c.slug, c]));
  const liveCategoryById = new Map(catalogCategories.map((c) => [c.id, c]));

  for (const cat of catalogCategories) {
    if (!cat.parent_id) continue;
    const phrases = [
      cat.name,
      cat.slug.replace(/_/g, ' '),
      ...(cat.synonyms ?? []),
      ...(SYNONYM_MAP[cat.slug] ?? []),
    ];
    if (matchesAnySynonym(normText, phrases)) {
      detectedSubSlugs.add(cat.slug);
      detectedCategoryNames.add(cat.name);
      const parent = liveCategoryById.get(cat.parent_id);
      if (parent) detectedParentSlugs.add(parent.slug);
    }
  }

  // Also check built-in Tier-2 dictionary (covers when live Supabase hasn't been seeded yet)
  for (const sub of ALL_SUB_CATEGORIES) {
    const phrases = [sub.label, sub.slug.replace(/_/g, ' '), ...sub.synonyms];
    if (matchesAnySynonym(normText, phrases)) {
      detectedSubSlugs.add(sub.slug);
      detectedParentSlugs.add(sub.parentSlug);
      const liveMatch = liveCategoryBySlug.get(sub.slug);
      detectedCategoryNames.add(liveMatch?.name || sub.label);
    }
  }

  // 3. Detect Tier-1 Parent categories if mentioned explicitly
  for (const cat of catalogCategories) {
    if (cat.parent_id) continue;
    const phrases = [
      cat.name,
      cat.slug.replace(/_/g, ' '),
      ...(cat.synonyms ?? []),
      ...(SYNONYM_MAP[cat.slug] ?? []),
    ];
    if (matchesAnySynonym(normText, phrases)) {
      detectedParentSlugs.add(cat.slug);
      if (detectedSubSlugs.size === 0) {
        detectedCategoryNames.add(cat.name);
      }
    }
  }
  for (const parent of CATEGORY_OPTIONS) {
    if (matchesAnySynonym(normText, [parent.label, ...parent.synonyms])) {
      detectedParentSlugs.add(parent.slug);
    }
  }

  // 4. Detect Context Tags (Tier 3)
  const tagSlugsToCheck = [
    'nhom_nho',
    'nhom_vua',
    'nhom_dong',
    'phong_rieng',
    'gia_sv',
    'mo_khuya',
    'gui_xe',
    'dat_ban_truoc',
    'it_on',
    'gan_bus_metro',
  ];
  for (const slug of tagSlugsToCheck) {
    if (matchesAnySynonym(normText, SYNONYM_MAP[slug] ?? [])) {
      detectedTagSlugs.add(slug);
    }
  }
  for (const tag of catalogTags) {
    if (matchesAnySynonym(normText, [tag.name, tag.slug.replace(/_/g, ' ')])) {
      detectedTagSlugs.add(tag.slug);
    }
  }

  // 5. Detect Budget / Price Range
  if (matchesAnySynonym(normText, ['duoi 50k', 'gia sv', 'sinh vien', 're', 'binh dan'])) {
    detectedPriceRange = 'duoi_50k';
  } else if (matchesAnySynonym(normText, ['100k', '150k', '50k 150k'])) {
    detectedPriceRange = '50k_150k';
  } else if (matchesAnySynonym(normText, ['200k', '250k', '300k', '150k 300k'])) {
    detectedPriceRange = '150k_300k';
  } else if (matchesAnySynonym(normText, ['tren 300k', 'sang chanh', 'cao cap', 'fine dining'])) {
    detectedPriceRange = 'tren_300k';
  }

  return {
    detectedAreaSlugs: Array.from(detectedAreaSlugs),
    detectedAreaNames: Array.from(detectedAreaNames),
    detectedParentSlugs: Array.from(detectedParentSlugs),
    detectedSubSlugs: Array.from(detectedSubSlugs),
    detectedCategoryNames: Array.from(detectedCategoryNames),
    detectedTagSlugs: Array.from(detectedTagSlugs),
    detectedPriceRange,
  };
}

function matchesRoomPriceTierStrict(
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
  if (priceTier === 'budget') return place.priceMin <= 100_000;
  if (priceTier === 'mid') return place.priceMin <= 250_000 && place.priceMax >= 80_000;
  if (priceTier === 'premium') return place.priceMax >= 200_000;
  return true;
}

function getPlaceHaystack(place: PlaceOption): string {
  return normalizeVietnameseText(
    [
      place.name,
      place.description,
      place.highlight,
      place.searchKeywords ?? '',
      place.category,
      ...(place.categoryNames ?? []),
      ...(place.categorySlugs ?? []).map((s) => s.replace(/_/g, ' ')),
      ...(place.tags ?? []),
    ].join(' ')
  );
}

function matchesAreaStrict(place: PlaceOption, areaFilter: string): boolean {
  // Multi-area selections are joined with " · " (e.g. "Trung tâm (Q1, Q3, Bình Thạnh) · Thủ Đức").
  // Only fall back to splitting by comma when the filter has no parenthesized district list.
  const rawParts = areaFilter.includes('·')
    ? areaFilter.split('·')
    : areaFilter.includes('(')
      ? [areaFilter]
      : areaFilter.split(',');
  const areaTokens = rawParts
    .map((part) => normalizeVietnameseText(part))
    .filter((token) => token.length > 0 && token !== 'tat ca' && token !== 'all');
  if (areaTokens.length === 0) return true;

  const normPlaceArea = normalizeVietnameseText(place.area);
  const placeAreaPrefix = normPlaceArea.split('·')[0].trim();
  const placeAreaSlug = normalizeVietnameseText((place.areaSlug ?? '').replace(/_/g, ' '));

  return areaTokens.some((token) => {
    if (
      normPlaceArea.includes(token) ||
      (placeAreaPrefix.length > 0 && token.includes(placeAreaPrefix)) ||
      (placeAreaSlug.length > 0 && (placeAreaSlug === token || token.includes(placeAreaSlug)))
    ) {
      return true;
    }
    // Check synonyms from AREA_OPTIONS
    const matchedAreaOpt = AREA_OPTIONS.find(
      (opt) =>
        normalizeVietnameseText(opt.label).includes(token) ||
        opt.slug === token.replace(/\s+/g, '_') ||
        opt.synonyms.some((syn) => token.includes(syn) || syn.includes(token))
    );
    if (matchedAreaOpt) {
      if (place.areaSlug === matchedAreaOpt.slug) return true;
      return matchesAnySynonym(normPlaceArea, [matchedAreaOpt.label, ...matchedAreaOpt.synonyms]);
    }
    return false;
  });
}

function resolveSlugAndSynonymsForToken(
  token: string,
  catalogCategories: CatalogCategoryLike[]
): { slug: string; parentSlug: string | null; phrases: string[]; isSubCategory: boolean } {
  const norm = normalizeVietnameseText(token);
  const live = catalogCategories.find(
    (c) =>
      c.slug === token ||
      normalizeVietnameseText(c.slug.replace(/_/g, ' ')) === norm ||
      normalizeVietnameseText(c.name) === norm
  );
  if (live) {
    const parentObj = live.parent_id
      ? catalogCategories.find((c) => c.id === live.parent_id)
      : null;
    return {
      slug: live.slug,
      parentSlug: parentObj?.slug ?? null,
      phrases: [
        live.name,
        live.slug.replace(/_/g, ' '),
        ...(live.synonyms ?? []),
        ...(SYNONYM_MAP[live.slug] ?? []),
      ],
      isSubCategory: Boolean(live.parent_id),
    };
  }

  const builtInSub = ALL_SUB_CATEGORIES.find(
    (s) => s.slug === token || normalizeVietnameseText(s.label) === norm
  );
  if (builtInSub) {
    return {
      slug: builtInSub.slug,
      parentSlug: builtInSub.parentSlug,
      phrases: [builtInSub.label, builtInSub.slug.replace(/_/g, ' '), ...builtInSub.synonyms],
      isSubCategory: true,
    };
  }

  const builtInParent = CATEGORY_OPTIONS.find(
    (p) => p.slug === token || normalizeVietnameseText(p.label) === norm
  );
  if (builtInParent) {
    const childPhrases = builtInParent.subCategories.flatMap((s) => [s.label, ...s.synonyms]);
    return {
      slug: builtInParent.slug,
      parentSlug: null,
      phrases: [builtInParent.label, ...builtInParent.synonyms, ...childPhrases],
      isSubCategory: false,
    };
  }

  return { slug: norm, parentSlug: null, phrases: [token], isSubCategory: false };
}

function placeMatchesCategoryTarget(
  place: PlaceOption,
  target: { slug: string; phrases: string[]; isSubCategory: boolean },
  catalogCategories: CatalogCategoryLike[]
): boolean {
  const slugs = place.categorySlugs ?? [];
  if (slugs.includes(target.slug)) return true;

  // If target is a parent category, also accept any child category under that parent
  if (!target.isSubCategory) {
    const parentRow = catalogCategories.find((c) => c.slug === target.slug && !c.parent_id);
    if (parentRow) {
      const childSlugs = catalogCategories
        .filter((c) => c.parent_id === parentRow.id)
        .map((c) => c.slug);
      if (childSlugs.some((cs) => slugs.includes(cs))) return true;
    }
    const builtInParent = CATEGORY_OPTIONS.find((p) => p.slug === target.slug);
    if (builtInParent) {
      const childSlugs = builtInParent.subCategories.map((s) => s.slug);
      if (childSlugs.some((cs) => slugs.includes(cs))) return true;
    }
  }

  const haystack = getPlaceHaystack(place);
  return matchesAnySynonym(haystack, target.phrases);
}

/**
 * Strict-first ranking engine:
 * - Always applies AND on Area + Specific Sub-Category / Title Intent (never secretly mixes off-topic places).
 * - If fewer than 3 exact matches exist, populates `expandedPlaces` (same Area + same Parent Category)
 *   so the UI can offer an explicit opt-in "Mở rộng thêm quán cùng nhóm" button.
 */
export function rankPlacesForRoom(
  catalogPlaces: PlaceOption[],
  params: {
    title?: string;
    area: string;
    activities: ActivityType[];
    selectedSubCategories?: string[];
    selectedTags?: string[];
    priceTier?: RoomPriceTier;
    customMaxPriceVnd?: number | null;
    catalogAreas?: CatalogAreaLike[];
    catalogCategories?: CatalogCategoryLike[];
    catalogTags?: CatalogTagLike[];
    maxCount?: number;
  }
): RoomRankingResult {
  const maxCount = params.maxCount ?? 60;
  const catalogCategories = params.catalogCategories ?? [];
  const priceTier = params.priceTier ?? 'all';
  const selectedTags = params.selectedTags ?? [];

  const detectedIntent = extractIntentFromTitle(
    params.title ?? '',
    params.catalogAreas ?? [],
    catalogCategories,
    params.catalogTags ?? []
  );

  if (catalogPlaces.length === 0) {
    return { primaryPlaces: [], expandedPlaces: [], isLowInventory: true, detectedIntent };
  }

  // Resolve explicit sub-categories vs parent activities
  const explicitTargets = [...(params.selectedSubCategories ?? []), ...params.activities]
    .filter(Boolean)
    .map((tok) => resolveSlugAndSynonymsForToken(tok, catalogCategories));

  const explicitSubTargets = explicitTargets.filter((t) => t.isSubCategory);
  const explicitParentTargets = explicitTargets.filter((t) => !t.isSubCategory);

  // If user didn't explicitly pick a sub-category, check if room title expresses a clear sub-category intent (e.g. "Ăn lẩu")
  const titleSubTargets =
    explicitSubTargets.length === 0 && detectedIntent.detectedSubSlugs.length > 0
      ? detectedIntent.detectedSubSlugs.map((slug) =>
          resolveSlugAndSynonymsForToken(slug, catalogCategories)
        )
      : [];

  const activeSubTargets = explicitSubTargets.length > 0 ? explicitSubTargets : titleSubTargets;
  const effectiveArea =
    params.area.trim() || detectedIntent.detectedAreaNames.join(', ');

  // 1. STRICT AREA FILTER
  const areaPool = catalogPlaces.filter((place) => matchesAreaStrict(place, effectiveArea));

  // 2. STRICT CATEGORY / SUB-CATEGORY FILTER
  // If a parent category has one or more of its own sub-categories selected (e.g. "Ăn uống" + "Lẩu"),
  // narrow that parent to the selected sub-category. Keep other unrelated parents active
  // (e.g. "Ăn uống" + "Lẩu" + "Cà phê & Chilling" => matches "Lẩu" OR "Cà phê & Chilling").
  const subParentSlugs = new Set(
    activeSubTargets.map((t) => t.parentSlug).filter((s): s is string => Boolean(s))
  );
  const standaloneParentTargets = explicitParentTargets.filter(
    (p) => !subParentSlugs.has(p.slug)
  );
  const effectiveCategoryTargets = [...activeSubTargets, ...standaloneParentTargets];

  const strictCategoryPool = areaPool.filter((place) => {
    if (effectiveCategoryTargets.length > 0) {
      return effectiveCategoryTargets.some((t) =>
        placeMatchesCategoryTarget(place, t, catalogCategories)
      );
    }
    return true;
  });

  // 3. STRICT PRICE FILTER (soft-fallback within strictCategoryPool only if price yields 0)
  const priceFiltered =
    priceTier !== 'all'
      ? strictCategoryPool.filter((p) =>
          matchesRoomPriceTierStrict(p, priceTier, params.customMaxPriceVnd)
        )
      : strictCategoryPool;
  const primaryPool = priceFiltered.length > 0 ? priceFiltered : strictCategoryPool;

  // 4. SCORE & SORT PRIMARY POOL
  const allActiveTags = Array.from(new Set([...selectedTags, ...detectedIntent.detectedTagSlugs]));
  const scorePlace = (place: PlaceOption): number => {
    let score = 0;
    const haystack = getPlaceHaystack(place);
    if (activeSubTargets.some((t) => placeMatchesCategoryTarget(place, t, catalogCategories))) {
      score += 60;
    }
    for (const tag of allActiveTags) {
      const tagPhrases = [tag, tag.replace(/_/g, ' '), ...(SYNONYM_MAP[tag] ?? [])];
      if (matchesAnySynonym(haystack, tagPhrases)) score += 25;
    }
    if (place.isFeatured) score += 20;
    if ((place.realVideos?.length ?? 0) > 0) score += 12;
    if (place.imageUrl) score += 5;
    return score;
  };

  const primaryPlaces = [...primaryPool]
    .sort((a, b) => scorePlace(b) - scorePlace(a))
    .slice(0, maxCount);

  // 5. OPT-IN EXPANDED POOL (same area + same parent category, never auto-mixed into primaryPlaces)
  const primaryIds = new Set(primaryPlaces.map((p) => p.id));
  const expansionParentSlugs = new Set<string>([
    ...explicitParentTargets.map((t) => t.slug),
    ...activeSubTargets.map((t) => t.parentSlug).filter((s): s is string => Boolean(s)),
    ...detectedIntent.detectedParentSlugs,
  ]);

  const expansionTargets = Array.from(expansionParentSlugs).map((slug) =>
    resolveSlugAndSynonymsForToken(slug, catalogCategories)
  );

  const expandedCandidates = areaPool
    .filter((place) => {
      if (primaryIds.has(place.id)) return false;
      if (expansionTargets.length > 0) {
        return expansionTargets.some((t) =>
          placeMatchesCategoryTarget(place, t, catalogCategories)
        );
      }
      return true;
    })
    .sort((a, b) => scorePlace(b) - scorePlace(a))
    .slice(0, 15)
    .map((p) => ({ ...p, isExpandedFallback: true }));

  return {
    primaryPlaces,
    expandedPlaces: expandedCandidates,
    isLowInventory: primaryPlaces.length < 3,
    detectedIntent,
  };
}

/**
 * Aggregates member preference votes in `group_vote` mode and produces the winning
 * area(s), category/sub-category list, and ranked places.
 */
export function aggregateGroupPreferenceVotes(
  votes: Array<GroupPreferenceVote | null | undefined>
): {
  areaCounts: Array<{ name: string; count: number }>;
  categoryCounts: Array<{ name: string; count: number }>;
  winningAreas: string[];
  winningCategories: string[];
  totalVoters: number;
} {
  const areaMap = new Map<string, number>();
  const catMap = new Map<string, number>();
  let totalVoters = 0;

  for (const vote of votes) {
    if (!vote) continue;
    const hasAny = (vote.areas?.length ?? 0) > 0 || (vote.categories?.length ?? 0) > 0;
    if (!hasAny) continue;
    totalVoters += 1;
    for (const a of Array.from(new Set(vote.areas ?? []))) {
      areaMap.set(a, (areaMap.get(a) ?? 0) + 1);
    }
    for (const c of Array.from(new Set(vote.categories ?? []))) {
      catMap.set(c, (catMap.get(c) ?? 0) + 1);
    }
  }

  const areaCounts = Array.from(areaMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
  const categoryCounts = Array.from(catMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  const topAreaScore = areaCounts[0]?.count ?? 0;
  const winningAreas = areaCounts
    .filter((a) => a.count >= Math.max(1, topAreaScore - 1))
    .slice(0, 2)
    .map((a) => a.name);

  const topCatScore = categoryCounts[0]?.count ?? 0;
  const winningCategories = categoryCounts
    .filter((c) => c.count >= Math.max(1, topCatScore - 1))
    .slice(0, 3)
    .map((c) => c.name);

  return {
    areaCounts,
    categoryCounts,
    winningAreas,
    winningCategories,
    totalVoters,
  };
}
