import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * Frontend Supabase client configuration.
 * Strictly reads ONLY public client environment variables (URL + Publishable/Anon key).
 * NEVER reads or bundles SUPABASE_SERVICE_ROLE_KEY in browser code.
 */
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const SUPABASE_PUBLISHABLE_KEY =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ||
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  '';

export const isSupabaseConfigured: boolean = Boolean(
  SUPABASE_URL &&
    SUPABASE_PUBLISHABLE_KEY &&
    /^https?:\/\//i.test(SUPABASE_URL)
);

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: 'chotkeo_admin_supabase_auth_v1',
      },
    });
  }
  return cachedClient;
}

export function requireSupabaseClient(): SupabaseClient {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(
      'Chưa cấu hình biến môi trường Supabase (VITE_SUPABASE_URL và VITE_SUPABASE_PUBLISHABLE_KEY).'
    );
  }
  return client;
}

/**
 * Converts Vietnamese strings into clean URL-safe slugs.
 */
export function slugifyVietnamese(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
}

/**
 * Validates that an external URL strictly uses http:// or https://
 * (blocks javascript:, data:, vbscript:, etc.).
 */
export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Translates common PostgREST / Postgres errors into clear Vietnamese messages.
 */
export function formatSupabaseError(error: unknown, fallback = 'Không thể thực hiện thao tác.'): string {
  if (!error || typeof error !== 'object') return fallback;
  const err = error as { code?: string; message?: string; details?: string };

  if (err.code === '23505') {
    return 'Dữ liệu đã tồn tại (trùng slug hoặc email). Vui lòng chọn giá trị khác.';
  }
  if (err.code === '42501') {
    return 'Bạn không có quyền thực hiện thao tác ghi dữ liệu này.';
  }
  if (err.code === '23503') {
    return 'Không thể xóa mục này vì đang được liên kết với dữ liệu khác.';
  }
  if (err.code === '23514') {
    return 'Dữ liệu nhập chưa hợp lệ với ràng buộc hệ thống. Vui lòng kiểm tra lại.';
  }
  if (err.message) {
    if (err.message.toLowerCase().includes('invalid login credentials')) {
      return 'Email hoặc mật khẩu quản trị chưa chính xác.';
    }
    if (err.message.toLowerCase().includes('email not confirmed')) {
      return 'Tài khoản chưa được xác nhận email trong Supabase Auth.';
    }
    return err.message;
  }
  return fallback;
}
