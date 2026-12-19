import type { IncomingMessage, ServerResponse } from 'http';

function readEnv(keys: string[]): string {
  for (const key of keys) {
    const raw = process.env[key];
    if (typeof raw === 'string' && raw.trim().length > 0) {
      return raw
        .trim()
        .replace(/^["']+/, '')
        .replace(/["',;]+$/, '')
        .trim();
    }
  }
  return '';
}

function sendJson(
  res: ServerResponse,
  statusCode: number,
  body: Record<string, unknown>,
  cacheControl?: string
): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (cacheControl) {
    res.setHeader('Cache-Control', cacheControl);
  }
  res.end(JSON.stringify(body));
}

async function fetchSupabaseRest<T>(
  baseUrl: string,
  anonKey: string,
  pathWithQuery: string,
  timeoutMs = 8000
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${baseUrl}/rest/v1/${pathWithQuery}`, {
      method: 'GET',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Supabase REST ${response.status}`);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' }, 'no-store');
    return;
  }

  const supabaseUrl = readEnv(['SUPABASE_URL', 'VITE_SUPABASE_URL']).replace(/\/+$/, '');
  const supabaseAnonKey = readEnv(['SUPABASE_ANON_KEY', 'VITE_SUPABASE_ANON_KEY']);

  if (!supabaseUrl || !supabaseAnonKey) {
    sendJson(
      res,
      503,
      { ok: false, error: 'Supabase environment not configured' },
      'no-store'
    );
    return;
  }

  const placesSelectExtended = encodeURIComponent(
    'id,name,short_description,description,address,area_id,google_maps_url,min_price,max_price,price_unit,price_note,price_range,capacity_note,is_featured,search_keywords,thumbnail_url,areas(name,slug),place_categories(categories(id,name,slug,parent_id)),place_tags(tags(id,name,slug,tag_group)),place_images(image_url,is_thumbnail,display_order),place_videos(id,title,source_type,source_url,embed_url,thumbnail_url,aspect_ratio,description,display_order,status)'
  );
  const placesSelectLegacy = encodeURIComponent(
    'id,name,short_description,description,address,area_id,google_maps_url,min_price,max_price,price_unit,price_note,thumbnail_url,areas(name,slug),place_categories(categories(name,slug)),place_tags(tags(name)),place_images(image_url,is_thumbnail,display_order),place_videos(id,title,source_type,source_url,embed_url,thumbnail_url,aspect_ratio,description,display_order,status)'
  );

  const reqUrl = req.url || '';
  const bypassCache = reqUrl.includes('v=') || reqUrl.includes('fresh=1');

  try {
    const [areas, categories, tags, places] = await Promise.all([
      fetchSupabaseRest<unknown[]>(
        supabaseUrl,
        supabaseAnonKey,
        'areas?select=id,name,slug&is_active=eq.true&order=display_order.asc,name.asc'
      ),
      fetchSupabaseRest<unknown[]>(
        supabaseUrl,
        supabaseAnonKey,
        'categories?select=id,name,slug,parent_id,synonyms&is_active=eq.true&order=display_order.asc,name.asc'
      ).catch(() =>
        fetchSupabaseRest<unknown[]>(
          supabaseUrl,
          supabaseAnonKey,
          'categories?select=id,name,slug&is_active=eq.true&order=display_order.asc,name.asc'
        ).catch(() => [])
      ),
      fetchSupabaseRest<unknown[]>(
        supabaseUrl,
        supabaseAnonKey,
        'tags?select=id,name,slug,tag_group&order=name.asc'
      ).catch(() =>
        fetchSupabaseRest<unknown[]>(
          supabaseUrl,
          supabaseAnonKey,
          'tags?select=id,name,slug&order=name.asc'
        ).catch(() => [])
      ),
      fetchSupabaseRest<unknown[]>(
        supabaseUrl,
        supabaseAnonKey,
        `places?select=${placesSelectExtended}&status=eq.published&order=is_featured.desc,updated_at.desc`
      ).catch(() =>
        fetchSupabaseRest<unknown[]>(
          supabaseUrl,
          supabaseAnonKey,
          `places?select=${placesSelectLegacy}&status=eq.published&order=updated_at.desc`
        )
      ),
    ]);

    // Shield Supabase Free tier: Vercel Edge caches for 5 min and serves stale-while-revalidate for 10 min
    sendJson(
      res,
      200,
      {
        ok: true,
        areas: Array.isArray(areas) ? areas : [],
        categories: Array.isArray(categories) ? categories : [],
        tags: Array.isArray(tags) ? tags : [],
        places: Array.isArray(places) ? places : [],
        fetchedAt: Date.now(),
      },
      bypassCache
        ? 'no-store'
        : 'public, max-age=60, s-maxage=300, stale-while-revalidate=600'
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch catalog';
    sendJson(res, 502, { ok: false, error: message }, 'no-store');
  }
}
