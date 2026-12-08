import { isSafeHttpUrl } from './supabase';

export const PLACE_IMAGES_BUCKET = 'place-images';
export const PLACE_VIDEOS_BUCKET = 'place-videos';

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB (matches bucket limit)
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB (matches bucket limit)

export const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);

export const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm']);

const IMAGE_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

const VIDEO_MIME_TO_EXT: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
};

export function validateImageFile(file: File): { ok: true; ext: string } | { ok: false; error: string } {
  if (!ALLOWED_IMAGE_MIMES.has(file.type)) {
    return {
      ok: false,
      error: `Ảnh "${file.name}" không đúng định dạng. Chỉ hỗ trợ JPG, PNG, WebP hoặc AVIF.`,
    };
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      error: `Ảnh "${file.name}" vượt quá giới hạn 10 MB (${formatFileSize(file.size)}).`,
    };
  }
  const ext = IMAGE_MIME_TO_EXT[file.type] ?? 'jpg';
  return { ok: true, ext };
}

export function validateVideoFile(file: File): { ok: true; ext: string } | { ok: false; error: string } {
  if (!ALLOWED_VIDEO_MIMES.has(file.type)) {
    return {
      ok: false,
      error: `Video "${file.name}" không đúng định dạng. Chỉ hỗ trợ MP4 hoặc WebM.`,
    };
  }
  if (file.size <= 0 || file.size > MAX_VIDEO_BYTES) {
    return {
      ok: false,
      error: `Video "${file.name}" vượt quá giới hạn 50 MB (${formatFileSize(file.size)}).`,
    };
  }
  const ext = VIDEO_MIME_TO_EXT[file.type] ?? 'mp4';
  return { ok: true, ext };
}

/**
 * Generates a collision-resistant, traversal-safe Storage object path.
 */
export function buildSafeStoragePath(folder: string, placeId: string, ext: string): string {
  const safeFolder = folder.replace(/[^a-z0-9_-]/gi, '');
  const safePlaceId = placeId.replace(/[^a-z0-9_-]/gi, '');
  const safeExt = ext.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin';
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 12);
  return `${safeFolder}/${safePlaceId}/${Date.now()}-${rand}.${safeExt}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatVndPriceRange(minPrice: number, maxPrice: number, unit: string): string {
  const fmt = (val: number) => `${Math.max(0, Math.round(val)).toLocaleString('vi-VN')}đ`;
  const cleanUnit = unit.trim();
  if (minPrice <= 0 && maxPrice <= 0) {
    return 'Miễn phí / Chưa cập nhật';
  }
  const range =
    maxPrice > minPrice ? `${fmt(minPrice)} – ${fmt(maxPrice)}` : fmt(Math.max(minPrice, maxPrice));
  return cleanUnit ? `${range} (${cleanUnit})` : range;
}

export interface ParsedTikTokUrl {
  valid: boolean;
  isShortLink: boolean;
  videoId: string | null;
  normalizedSourceUrl: string;
  embedUrl: string;
  error?: string;
}

const TIKTOK_ALLOWED_HOSTS = new Set([
  'tiktok.com',
  'www.tiktok.com',
  'm.tiktok.com',
  'vt.tiktok.com',
  'vm.tiktok.com',
]);

/**
 * Parses and validates TikTok video links.
 * Only constructs embed URLs pointing to the official TikTok embed v2 endpoint with a numeric video ID.
 */
export function parseTikTokUrl(raw: string): ParsedTikTokUrl {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      valid: false,
      isShortLink: false,
      videoId: null,
      normalizedSourceUrl: '',
      embedUrl: '',
      error: 'Vui lòng nhập đường dẫn video TikTok.',
    };
  }

  if (!isSafeHttpUrl(trimmed)) {
    return {
      valid: false,
      isShortLink: false,
      videoId: null,
      normalizedSourceUrl: '',
      embedUrl: '',
      error: 'URL TikTok phải bắt đầu bằng https:// hoặc http://.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      isShortLink: false,
      videoId: null,
      normalizedSourceUrl: '',
      embedUrl: '',
      error: 'Đường dẫn TikTok không đúng định dạng URL.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!TIKTOK_ALLOWED_HOSTS.has(host)) {
    return {
      valid: false,
      isShortLink: false,
      videoId: null,
      normalizedSourceUrl: '',
      embedUrl: '',
      error: 'Chỉ chấp nhận đường dẫn từ tên miền chính thức của TikTok (tiktok.com).',
    };
  }

  const path = parsed.pathname;

  // Match /@user/video/1234567890, /v/1234567890.html, /embed/v2/1234567890, /player/v1/1234567890, /t/...
  const idMatch =
    path.match(/\/video\/(\d{8,25})/) ||
    path.match(/\/v\/(\d{8,25})/) ||
    path.match(/\/embed\/v2\/(\d{8,25})/) ||
    path.match(/\/player\/v1\/(\d{8,25})/);

  if (idMatch && idMatch[1]) {
    const videoId = idMatch[1];
    return {
      valid: true,
      isShortLink: false,
      videoId,
      normalizedSourceUrl: trimmed,
      embedUrl: `https://www.tiktok.com/embed/v2/${videoId}`,
    };
  }

  // Short share links (vt.tiktok.com / vm.tiktok.com / tiktok.com/t/...)
  if (host === 'vt.tiktok.com' || host === 'vm.tiktok.com' || /^\/t\/[a-zA-Z0-9]+/.test(path)) {
    return {
      valid: true,
      isShortLink: true,
      videoId: null,
      normalizedSourceUrl: trimmed,
      embedUrl: '',
    };
  }

  return {
    valid: false,
    isShortLink: false,
    videoId: null,
    normalizedSourceUrl: '',
    embedUrl: '',
    error:
      'Không tìm thấy mã video trong đường dẫn TikTok. Hãy dán link dạng https://www.tiktok.com/@ten/video/1234567890...',
  };
}

/**
 * Strict allowlist check before passing any URL into an <iframe src>.
 */
export function isSafeTikTokEmbedUrl(url: string): boolean {
  return /^https:\/\/www\.tiktok\.com\/embed\/v2\/\d{8,25}$/.test(url.trim());
}
