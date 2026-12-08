import { formatSupabaseError, requireSupabaseClient } from '../lib/supabase';
import { PublishStatus, VideoSourceType } from '../types/admin';

export type AnalyticsRangeDays = 7 | 30 | 0; // 0 = all time

export interface DailyAnalyticsPoint {
  dateIso: string;
  label: string;
  impressions: number;
  likes: number;
  skips: number;
  openMaps: number;
}

export interface TopEngagedPlace {
  placeId: string;
  name: string;
  areaName: string;
  status: PublishStatus;
  impressions: number;
  likes: number;
  skips: number;
  openMaps: number;
  likeRatePct: number;
}

export interface AreaDistributionItem {
  areaId: string;
  areaName: string;
  publishedCount: number;
  totalCount: number;
}

export interface RecentPlaceItem {
  id: string;
  name: string;
  status: PublishStatus;
  areaName: string;
  updatedAt: string;
}

export interface RecentVideoItem {
  id: string;
  title: string;
  sourceType: VideoSourceType;
  status: PublishStatus;
  placeName: string;
  updatedAt: string;
}

export interface AdminDashboardSnapshot {
  counts: {
    placesPublished: number;
    placesDraft: number;
    placesArchived: number;
    videosPublished: number;
    videosDraft: number;
    areasActive: number;
    categoriesActive: number;
    tagsTotal: number;
  };
  analyticsTotals: {
    impressions: number;
    likes: number;
    skips: number;
    openMaps: number;
    likeRatePct: number;
  };
  dailyTrend: DailyAnalyticsPoint[];
  topPlaces: TopEngagedPlace[];
  areaDistribution: AreaDistributionItem[];
  recentPlaces: RecentPlaceItem[];
  recentVideos: RecentVideoItem[];
}

function buildDateBuckets(days: number): Map<string, DailyAnalyticsPoint> {
  const map = new Map<string, DailyAnalyticsPoint>();
  const count = days > 0 ? days : 14;
  const now = new Date();
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const dateIso = `${yyyy}-${mm}-${dd}`;
    map.set(dateIso, {
      dateIso,
      label: `${dd}/${mm}`,
      impressions: 0,
      likes: 0,
      skips: 0,
      openMaps: 0,
    });
  }
  return map;
}

export async function fetchAdminDashboardSnapshot(
  rangeDays: AnalyticsRangeDays = 14 as AnalyticsRangeDays
): Promise<AdminDashboardSnapshot> {
  const supabase = requireSupabaseClient();

  const sinceIso =
    rangeDays > 0
      ? new Date(Date.now() - rangeDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

  let analyticsQuery = supabase
    .from('place_analytics')
    .select('place_id, event_type, created_at')
    .order('created_at', { ascending: false })
    .limit(5000);

  if (sinceIso) {
    analyticsQuery = analyticsQuery.gte('created_at', sinceIso);
  }

  const [
    areasRes,
    categoriesRes,
    tagsRes,
    placesRes,
    videosRes,
    analyticsRes,
  ] = await Promise.all([
    supabase
      .from('areas')
      .select('id, name, is_active, display_order')
      .order('display_order', { ascending: true }),
    supabase.from('categories').select('id', { count: 'exact', head: true }).eq('is_active', true),
    supabase.from('tags').select('id', { count: 'exact', head: true }),
    supabase
      .from('places')
      .select('id, name, status, area_id, updated_at, areas(name)')
      .order('updated_at', { ascending: false }),
    supabase
      .from('place_videos')
      .select('id, title, source_type, status, updated_at, places(name)')
      .order('updated_at', { ascending: false }),
    analyticsQuery,
  ]);

  if (areasRes.error) {
    throw new Error(formatSupabaseError(areasRes.error, 'Không thể tải dữ liệu khu vực.'));
  }
  if (placesRes.error) {
    throw new Error(formatSupabaseError(placesRes.error, 'Không thể tải dữ liệu địa điểm.'));
  }
  if (videosRes.error) {
    throw new Error(formatSupabaseError(videosRes.error, 'Không thể tải dữ liệu video.'));
  }
  if (analyticsRes.error) {
    throw new Error(formatSupabaseError(analyticsRes.error, 'Không thể tải thống kê tương tác.'));
  }

  const areasList = (areasRes.data ?? []) as {
    id: string;
    name: string;
    is_active: boolean;
    display_order: number;
  }[];

  const placesList = (placesRes.data ?? []) as unknown as {
    id: string;
    name: string;
    status: PublishStatus;
    area_id: string | null;
    updated_at: string;
    areas: { name: string } | { name: string }[] | null;
  }[];

  const videosList = (videosRes.data ?? []) as unknown as {
    id: string;
    title: string;
    source_type: VideoSourceType;
    status: PublishStatus;
    updated_at: string;
    places: { name: string } | { name: string }[] | null;
  }[];

  const analyticsRows = (analyticsRes.data ?? []) as {
    place_id: string | null;
    event_type: 'place_impression' | 'place_like' | 'place_skip' | 'place_open_map';
    created_at: string;
  }[];

  // 1. Counts
  let placesPublished = 0;
  let placesDraft = 0;
  let placesArchived = 0;
  const placeMap = new Map<
    string,
    { name: string; areaName: string; status: PublishStatus }
  >();

  for (const p of placesList) {
    if (p.status === 'published') placesPublished++;
    else if (p.status === 'draft') placesDraft++;
    else placesArchived++;

    const areaObj = Array.isArray(p.areas) ? p.areas[0] : p.areas;
    placeMap.set(p.id, {
      name: p.name,
      areaName: areaObj?.name ?? 'Chưa gán khu vực',
      status: p.status,
    });
  }

  let videosPublished = 0;
  let videosDraft = 0;
  for (const v of videosList) {
    if (v.status === 'published') videosPublished++;
    else if (v.status === 'draft') videosDraft++;
  }

  // 2. Area distribution
  const areaStatsMap = new Map<string, AreaDistributionItem>();
  for (const a of areasList) {
    areaStatsMap.set(a.id, {
      areaId: a.id,
      areaName: a.name,
      publishedCount: 0,
      totalCount: 0,
    });
  }
  for (const p of placesList) {
    if (p.area_id && areaStatsMap.has(p.area_id)) {
      const item = areaStatsMap.get(p.area_id)!;
      item.totalCount++;
      if (p.status === 'published') item.publishedCount++;
    }
  }
  const areaDistribution = Array.from(areaStatsMap.values()).sort(
    (a, b) => b.publishedCount - a.publishedCount || b.totalCount - a.totalCount
  );

  // 3. Analytics aggregation
  const buckets = buildDateBuckets(rangeDays === 30 ? 14 : rangeDays || 14);
  let impressions = 0;
  let likes = 0;
  let skips = 0;
  let openMaps = 0;

  const perPlaceStats = new Map<
    string,
    { impressions: number; likes: number; skips: number; openMaps: number }
  >();

  for (const ev of analyticsRows) {
    if (ev.event_type === 'place_impression') impressions++;
    else if (ev.event_type === 'place_like') likes++;
    else if (ev.event_type === 'place_skip') skips++;
    else if (ev.event_type === 'place_open_map') openMaps++;

    const dayKey = ev.created_at.slice(0, 10);
    const bucket = buckets.get(dayKey);
    if (bucket) {
      if (ev.event_type === 'place_impression') bucket.impressions++;
      else if (ev.event_type === 'place_like') bucket.likes++;
      else if (ev.event_type === 'place_skip') bucket.skips++;
      else if (ev.event_type === 'place_open_map') bucket.openMaps++;
    }

    if (ev.place_id) {
      const current = perPlaceStats.get(ev.place_id) ?? {
        impressions: 0,
        likes: 0,
        skips: 0,
        openMaps: 0,
      };
      if (ev.event_type === 'place_impression') current.impressions++;
      else if (ev.event_type === 'place_like') current.likes++;
      else if (ev.event_type === 'place_skip') current.skips++;
      else if (ev.event_type === 'place_open_map') current.openMaps++;
      perPlaceStats.set(ev.place_id, current);
    }
  }

  const totalVotes = likes + skips;
  const likeRatePct = totalVotes > 0 ? Math.round((likes / totalVotes) * 100) : 0;

  const topPlaces: TopEngagedPlace[] = Array.from(perPlaceStats.entries())
    .map(([placeId, stat]) => {
      const meta = placeMap.get(placeId);
      const votes = stat.likes + stat.skips;
      return {
        placeId,
        name: meta?.name ?? 'Địa điểm đã xóa',
        areaName: meta?.areaName ?? '—',
        status: meta?.status ?? 'archived',
        impressions: stat.impressions,
        likes: stat.likes,
        skips: stat.skips,
        openMaps: stat.openMaps,
        likeRatePct: votes > 0 ? Math.round((stat.likes / votes) * 100) : 0,
      };
    })
    .sort((a, b) => b.likes - a.likes || b.impressions - a.impressions)
    .slice(0, 6);

  // 4. Recent updates
  const recentPlaces: RecentPlaceItem[] = placesList.slice(0, 5).map((p) => {
    const areaObj = Array.isArray(p.areas) ? p.areas[0] : p.areas;
    return {
      id: p.id,
      name: p.name,
      status: p.status,
      areaName: areaObj?.name ?? 'Chưa gán khu vực',
      updatedAt: p.updated_at,
    };
  });

  const recentVideos: RecentVideoItem[] = videosList.slice(0, 5).map((v) => {
    const placeObj = Array.isArray(v.places) ? v.places[0] : v.places;
    return {
      id: v.id,
      title: v.title,
      sourceType: v.source_type,
      status: v.status,
      placeName: placeObj?.name ?? 'Không rõ địa điểm',
      updatedAt: v.updated_at,
    };
  });

  return {
    counts: {
      placesPublished,
      placesDraft,
      placesArchived,
      videosPublished,
      videosDraft,
      areasActive: areasList.filter((a) => a.is_active).length,
      categoriesActive: categoriesRes.count ?? 0,
      tagsTotal: tagsRes.count ?? 0,
    },
    analyticsTotals: {
      impressions,
      likes,
      skips,
      openMaps,
      likeRatePct,
    },
    dailyTrend: Array.from(buckets.values()),
    topPlaces,
    areaDistribution,
    recentPlaces,
    recentVideos,
  };
}
