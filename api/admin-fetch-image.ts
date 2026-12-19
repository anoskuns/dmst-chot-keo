import type { IncomingMessage, ServerResponse } from 'http';

const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB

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

function sendJson(res: ServerResponse, statusCode: number, body: Record<string, unknown>): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase();
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  // Block RFC1918 & link-local IPv4 ranges (SSRF protection)
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lower);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > 32 * 1024) {
      throw new Error('Request body too large');
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

async function verifyAdminAccessToken(
  supabaseUrl: string,
  supabaseAnonKey: string,
  accessToken: string
): Promise<boolean> {
  if (!accessToken) return false;
  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    method: 'GET',
    headers: {
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });
  if (!userRes.ok) return false;
  const userData = (await userRes.json()) as { id?: string };
  if (!userData?.id) return false;

  const profileRes = await fetch(
    `${supabaseUrl}/rest/v1/admin_profiles?select=role,is_active&user_id=eq.${encodeURIComponent(userData.id)}&limit=1`,
    {
      method: 'GET',
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    }
  );
  if (!profileRes.ok) return false;
  const rows = (await profileRes.json()) as Array<{ role?: string; is_active?: boolean }>;
  const profile = rows[0];
  return Boolean(
    profile &&
      profile.is_active &&
      (profile.role === 'super_admin' || profile.role === 'editor')
  );
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return;
  }

  const supabaseUrl = readEnv(['SUPABASE_URL', 'VITE_SUPABASE_URL']).replace(/\/+$/, '');
  const supabaseAnonKey = readEnv(['SUPABASE_ANON_KEY', 'VITE_SUPABASE_ANON_KEY']);
  if (!supabaseUrl || !supabaseAnonKey) {
    sendJson(res, 503, { ok: false, error: 'Supabase chưa được cấu hình trên server.' });
    return;
  }

  const authHeader = String(req.headers.authorization || '');
  const token = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const isAdmin = await verifyAdminAccessToken(supabaseUrl, supabaseAnonKey, token).catch(
    () => false
  );
  if (!isAdmin) {
    sendJson(res, 401, { ok: false, error: 'Chỉ Admin (Editor/Super Admin) mới được dùng chức năng này.' });
    return;
  }

  let targetUrlStr = '';
  try {
    const body = await readJsonBody(req);
    targetUrlStr = typeof body.url === 'string' ? body.url.trim() : '';
  } catch {
    sendJson(res, 400, { ok: false, error: 'Dữ liệu gửi lên không hợp lệ.' });
    return;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(targetUrlStr);
  } catch {
    sendJson(res, 400, { ok: false, error: 'URL ảnh không hợp lệ.' });
    return;
  }

  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    sendJson(res, 400, { ok: false, error: 'Chỉ chấp nhận URL bắt đầu bằng https:// hoặc http://.' });
    return;
  }

  if (isBlockedHostname(parsedUrl.hostname)) {
    sendJson(res, 403, { ok: false, error: 'URL đích không được phép truy cập.' });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const upstream = await fetch(parsedUrl.toString(), {
      method: 'GET',
      redirect: 'follow',
      headers: {
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      },
      signal: controller.signal,
    });

    if (!upstream.ok) {
      sendJson(res, 502, {
        ok: false,
        error: `Không tải được ảnh từ nguồn ngoài (HTTP ${upstream.status}). Hãy thử chuột phải -> Sao chép hình ảnh rồi bấm Ctrl+V.`,
      });
      return;
    }

    const contentType = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!contentType.startsWith('image/')) {
      sendJson(res, 400, {
        ok: false,
        error: 'Đường dẫn này không phải file ảnh trực tiếp. Hãy chuột phải vào ảnh -> "Sao chép hình ảnh" rồi bấm Ctrl+V.',
      });
      return;
    }

    const arrayBuf = await upstream.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > MAX_IMAGE_BYTES) {
      sendJson(res, 413, {
        ok: false,
        error: 'Ảnh quá lớn (vượt quá 8MB) hoặc trống.',
      });
      return;
    }

    const base64 = Buffer.from(arrayBuf).toString('base64');
    sendJson(res, 200, {
      ok: true,
      contentType,
      base64,
      sizeBytes: arrayBuf.byteLength,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Lỗi tải ảnh từ URL';
    sendJson(res, 502, {
      ok: false,
      error: `Không thể tải ảnh (${msg}). Hãy thử Copy Image rồi bấm Ctrl+V.`,
    });
  } finally {
    clearTimeout(timer);
  }
}
