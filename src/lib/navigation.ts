import { AdminRoute } from '../types/admin';

export const NAVIGATE_EVENT = 'chotkeo:navigate';

export function getCurrentPathname(): string {
  if (typeof window === 'undefined') return '/';
  const raw = window.location.pathname || '/';
  return raw.length > 1 && raw.endsWith('/') ? raw.slice(0, -1) : raw;
}

export function navigateTo(path: string, replace = false): void {
  if (typeof window === 'undefined') return;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (replace) {
    window.history.replaceState({}, '', normalized);
  } else if (window.location.pathname + window.location.search !== normalized) {
    window.history.pushState({}, '', normalized);
  }
  window.dispatchEvent(new Event(NAVIGATE_EVENT));
}

export function isAdminPath(pathname: string): boolean {
  return pathname === '/admin' || pathname.startsWith('/admin/');
}

export function parseAdminRoute(pathname: string): AdminRoute | null {
  const clean = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  if (!isAdminPath(clean)) return null;

  if (clean === '/admin/login') return { page: 'login' };
  if (clean === '/admin') return { page: 'dashboard' };
  if (clean === '/admin/places') return { page: 'places' };
  if (clean === '/admin/places/new') return { page: 'place-new' };
  if (clean.startsWith('/admin/places/')) {
    const placeId = decodeURIComponent(clean.slice('/admin/places/'.length));
    if (placeId) return { page: 'place-edit', placeId };
  }
  if (clean === '/admin/videos') return { page: 'videos' };
  if (clean === '/admin/categories') return { page: 'categories' };
  if (clean === '/admin/feedback') return { page: 'feedback' };
  if (clean === '/admin/users') return { page: 'users' };

  return { page: 'dashboard' };
}
