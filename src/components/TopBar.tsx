import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  Heart,
  LogIn,
  LogOut,
  Plus,
  Settings,
  Share2,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { AppView, ProfileTabId, RoomData } from '../types/room';

interface TopBarProps {
  view: AppView;
  activeRoom: RoomData | null;
  onNavigateHome: () => void;
  onNavigateCreate: () => void;
  onNavigateJoin: () => void;
  onNavigateProfile: (tab?: ProfileTabId) => void;
  onOpenAuthModal: () => void;
  onOpenShareModal?: () => void;
}

export function TopBar({
  view,
  activeRoom,
  onNavigateHome,
  onNavigateCreate,
  onNavigateJoin,
  onNavigateProfile,
  onOpenAuthModal,
  onOpenShareModal,
}: TopBarProps) {
  const { user, profile, authReady, signOutUser, isFavorited, toggleFavorite } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const displayName = profile?.displayName || user?.displayName || 'Tài khoản';
  const photoURL = profile?.photoURL || user?.photoURL || '';
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  if (view.kind === 'room' && activeRoom) {
    const roomFav = Boolean(user && !activeRoom.isDemo && isFavorited('room', activeRoom.code));
    return (
      <header className="sticky top-0 z-30 h-15 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onNavigateHome}
              className="min-h-[44px] min-w-[44px] -ml-2 inline-flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
              aria-label="Quay lại trang chủ"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-bold text-slate-900 truncate font-display">
                {activeRoom.title}
              </p>
              <p className="text-xs text-slate-500 truncate">
                {activeRoom.area} · Mã {activeRoom.code}
                {activeRoom.isDemo ? ' · Demo' : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!activeRoom.isDemo && (
              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    onOpenAuthModal();
                    return;
                  }
                  toggleFavorite({
                    itemType: 'room',
                    itemId: activeRoom.code,
                    title: activeRoom.title,
                    subtitle: activeRoom.activities.join(' · '),
                    area: activeRoom.area,
                    imageUrl: activeRoom.places[0]?.imageUrl || '',
                    googleMapsUrl: '',
                    roomCode: activeRoom.code,
                  });
                }}
                aria-label={roomFav ? 'Bỏ lưu kèo' : 'Lưu kèo yêu thích'}
                className={`min-h-[44px] min-w-[44px] rounded-xl border inline-flex items-center justify-center transition-colors ${
                  roomFav
                    ? 'bg-orange-50 border-orange-200 text-orange-600'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-orange-600'
                }`}
              >
                <Heart className={`w-4 h-4 ${roomFav ? 'fill-orange-600' : ''}`} />
              </button>
            )}

            <button
              type="button"
              onClick={onOpenShareModal}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:bg-slate-800 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              <Share2 className="w-4 h-4" />
              <span>Mời bạn</span>
            </button>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 bg-white/92 backdrop-blur-md border-b border-slate-200/90">
      <div className="max-w-6xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={onNavigateHome}
          className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded-xl py-1 pr-1"
        >
          <span className="w-8 h-8 rounded-xl bg-orange-600 text-white font-display font-extrabold text-xs inline-flex items-center justify-center tracking-tight shadow-xs">
            CK
          </span>
          <span className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 font-display">
            Chốt Kèo
          </span>
        </button>

        {/* Zone 2: Balanced Action Controls (Tham gia · Tạo kèo mới · Đăng nhập / Avatar) */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onNavigateJoin}
            className={`min-h-[42px] px-3.5 sm:px-4 py-2 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center transition-all active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
              view.kind === 'join'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white border-slate-300 text-slate-800 hover:border-slate-400 hover:bg-slate-50'
            }`}
          >
            Tham gia
          </button>

          <button
            type="button"
            onClick={onNavigateCreate}
            className="min-h-[42px] px-3.5 sm:px-4 py-2 rounded-xl bg-orange-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-orange-700 active:scale-[0.98] transition-all shadow-xs whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
          >
            <Plus className="w-4 h-4 hidden sm:block shrink-0" aria-hidden="true" />
            <span>Tạo kèo mới</span>
          </button>

          {/* Auth Button or User Avatar Dropdown */}
          {authReady && user ? (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="Mở menu tài khoản cá nhân"
                className={`min-h-[42px] pl-1.5 pr-2.5 sm:pr-3 py-1 rounded-xl border inline-flex items-center gap-2 transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                  view.kind === 'profile'
                    ? 'bg-orange-50 border-orange-300 text-orange-950'
                    : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-800'
                }`}
              >
                {photoURL ? (
                  <img
                    src={photoURL}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-lg object-cover bg-slate-100 shrink-0"
                  />
                ) : (
                  <span className="w-7 h-7 rounded-lg bg-slate-900 text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                    {initials || 'CK'}
                  </span>
                )}
                <span className="hidden md:inline text-xs font-semibold max-w-[100px] truncate">
                  {displayName}
                </span>
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 bg-white rounded-2xl border border-slate-200 shadow-xl py-2 z-50"
                >
                  <div className="px-4 py-2.5 border-b border-slate-100">
                    <p className="text-sm font-bold text-slate-900 truncate">{displayName}</p>
                    <p className="text-xs text-slate-500 truncate">{user.email}</p>
                  </div>

                  <div className="py-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigateProfile('trips');
                      }}
                      className="w-full px-4 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 flex items-center gap-2.5 transition-colors"
                    >
                      <UserIcon className="w-4 h-4 text-slate-400" />
                      <span>Hồ sơ của tôi</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigateProfile('trips');
                      }}
                      className="w-full px-4 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 flex items-center gap-2.5 transition-colors"
                    >
                      <CalendarDays className="w-4 h-4 text-slate-400" />
                      <span>Chuyến đi của tôi</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigateProfile('favorites');
                      }}
                      className="w-full px-4 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 flex items-center gap-2.5 transition-colors"
                    >
                      <Heart className="w-4 h-4 text-slate-400" />
                      <span>Yêu thích</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onNavigateProfile('settings');
                      }}
                      className="w-full px-4 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 flex items-center gap-2.5 transition-colors"
                    >
                      <Settings className="w-4 h-4 text-slate-400" />
                      <span>Cài đặt tài khoản</span>
                    </button>
                  </div>

                  <div className="pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={async () => {
                        setMenuOpen(false);
                        await signOutUser();
                        onNavigateHome();
                      }}
                      className="w-full px-4 py-2.5 text-left text-sm font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 transition-colors"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="min-h-[42px] px-3.5 sm:px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
            >
              <LogIn className="w-4 h-4 hidden sm:block shrink-0" aria-hidden="true" />
              <span>Đăng nhập</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
