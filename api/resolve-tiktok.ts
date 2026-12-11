import type { IncomingMessage, ServerResponse } from 'http';

const ALLOWED_TIKTOK_HOSTS = new Set([
  'tiktok.com',
  'www.tiktok.com',
  'm.tiktok.com',
  'vt.tiktok.com',
  'vm.tiktok.com',
]);

function isAllowedTikTokHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    ALLOWED_TIKTOK_HOSTS.has(lower) ||
    lower.endsWith('.tiktok.com') ||
    lower.endsWith('.tiktokv.com')
  );
}

function extractVideoId(rawUrl: string): string | null {
  const patterns = [
    /\/video\/(\d{8,25})/,
    /\/photo\/(\d{8,25})/,
    /\/v\/(\d{8,25})/,
    /\/embed\/v2\/(\d{8,25})/,
    /\/player\/v1\/(\d{8,25})/,
  ];
  for (const regex of patterns) {
    const match = rawUrl.match(regex);
    if (match && match[1]) return match[1];
  }
  return null;
}

function buildPlayerUrl(videoId: string): string {
  return `https://www.tiktok.com/player/v1/${videoId}?autoplay=1&controls=1&rel=0&music_info=0&description=0`;
}

async function resolveViaTikTokOEmbed(targetUrl: string): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const oembedRes = await fetch(
      `https://www.tiktok.com/oembed?url=${encodeURIComponent(targetUrl)}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }
    );
    if (!oembedRes.ok) return null;
    const data = (await oembedRes.json()) as { embed_product_id?: string; html?: string };
    if (typeof data.embed_product_id === 'string' && /^\d{8,25}$/.test(data.embed_product_id)) {
      return data.embed_product_id;
    }
    if (typeof data.html === 'string') {
      const fromHtml = data.html.match(/data-video-id="(\d{8,25})"/)?.[1];
      if (fromHtml) return fromHtml;
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function sendJson(res: ServerResponse, statusCode: number, body: Record<string, unknown>): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return;
  }

  let rawTarget = '';
  try {
    const parsedReqUrl = new URL(req.url || '/', 'http://localhost');
    rawTarget = (parsedReqUrl.searchParams.get('url') || '').trim();
  } catch {
    sendJson(res, 400, { ok: false, error: 'Invalid request URL' });
    return;
  }

  if (!rawTarget || rawTarget.length > 500) {
    sendJson(res, 400, { ok: false, error: 'Missing or invalid url parameter' });
    return;
  }

  let currentUrl: URL;
  try {
    currentUrl = new URL(rawTarget);
  } catch {
    sendJson(res, 400, { ok: false, error: 'Invalid TikTok URL format' });
    return;
  }

  if (
    (currentUrl.protocol !== 'https:' && currentUrl.protocol !== 'http:') ||
    !ALLOWED_TIKTOK_HOSTS.has(currentUrl.hostname.toLowerCase())
  ) {
    sendJson(res, 400, { ok: false, error: 'Only official TikTok URLs are allowed' });
    return;
  }

  const directId = extractVideoId(currentUrl.pathname);
  if (directId) {
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
    sendJson(res, 200, {
      ok: true,
      videoId: directId,
      resolvedUrl: currentUrl.toString(),
      playerUrl: buildPlayerUrl(directId),
    });
    return;
  }

  // Follow redirects manually with strict TikTok host allowlist on every hop (SSRF-safe)
  const headers = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  };

  let hopUrl = currentUrl.toString();
  try {
    for (let hop = 0; hop < 6; hop++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6000);
      let response: Response;
      try {
        response = await fetch(hopUrl, {
          method: 'GET',
          redirect: 'manual',
          headers,
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeout);
      }

      const location = response.headers.get('location');
      if (response.status >= 300 && response.status < 400 && location) {
        const nextUrl = new URL(location, hopUrl);
        if (
          (nextUrl.protocol !== 'https:' && nextUrl.protocol !== 'http:') ||
          !isAllowedTikTokHostname(nextUrl.hostname)
        ) {
          sendJson(res, 400, { ok: false, error: 'Blocked redirect outside TikTok domain' });
          return;
        }
        hopUrl = nextUrl.toString();
        const idFromRedirect = extractVideoId(nextUrl.pathname);
        if (idFromRedirect) {
          res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
          sendJson(res, 200, {
            ok: true,
            videoId: idFromRedirect,
            resolvedUrl: hopUrl,
            playerUrl: buildPlayerUrl(idFromRedirect),
          });
          return;
        }
        continue;
      }

      // Fallback 1: Official TikTok oEmbed API
      const idFromOEmbed = await resolveViaTikTokOEmbed(hopUrl);
      if (idFromOEmbed) {
        res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
        sendJson(res, 200, {
          ok: true,
          videoId: idFromOEmbed,
          resolvedUrl: hopUrl,
          playerUrl: buildPlayerUrl(idFromOEmbed),
        });
        return;
      }

      // Fallback 2: Check final HTML canonical / video link
      const html = await response.text();
      const idFromHtml =
        extractVideoId(hopUrl) ||
        html.match(/"id"\s*:\s*"(\d{15,25})"/)?.[1] ||
        html.match(/https?:\/\/(?:www\.)?tiktok\.com\/@[^"'\s]+\/video\/(\d{8,25})/)?.[1] ||
        null;

      if (idFromHtml) {
        res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
        sendJson(res, 200, {
          ok: true,
          videoId: idFromHtml,
          resolvedUrl: hopUrl,
          playerUrl: buildPlayerUrl(idFromHtml),
        });
        return;
      }
      break;
    }

    sendJson(res, 404, {
      ok: false,
      error: 'Could not extract TikTok video ID from short link',
      resolvedUrl: hopUrl,
    });
  } catch {
    sendJson(res, 502, {
      ok: false,
      error: 'Failed to resolve TikTok short link',
    });
  }
}
