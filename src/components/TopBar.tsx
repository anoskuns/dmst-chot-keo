import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  Heart,
  HelpCircle,
  LogIn,
  LogOut,
  MessageCircle,
  Plus,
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
  onOpenGuide?: () => void;
  highlightGuide?: boolean;
  onOpenChat?: () => void;
  unreadChatCount?: number;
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
  onOpenGuide,
  highlightGuide = false,
  onOpenChat,
  unreadChatCount = 0,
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

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onOpenChat && (
              <button
                type="button"
                onClick={onOpenChat}
                title="Chat nhóm"
                aria-label={
                  unreadChatCount > 0
                    ? `Mở chat nhóm (${unreadChatCount} tin chưa đọc)`
                    : 'Mở chat nhóm'
                }
                className="relative sm:hidden min-h-[42px] min-w-[42px] rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center active:scale-95 transition-colors shrink-0"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                {unreadChatCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-600 text-white text-[10px] font-mono font-bold flex items-center justify-center ring-2 ring-white">
                    {unreadChatCount > 99 ? '99+' : unreadChatCount}
                  </span>
                )}
              </button>
            )}

            {onOpenGuide && (
              <button
                type="button"
                onClick={onOpenGuide}
                title="Hướng dẫn nhanh"
                aria-label="Hướng dẫn nhanh"
                className="hidden sm:inline-flex min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-orange-600 items-center justify-center gap-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <HelpCircle className="w-4 h-4 shrink-0" />
                <span>Hướng dẫn</span>
              </button>
            )}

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
              className="min-h-[42px] sm:min-h-[44px] px-3 sm:px-3.5 py-2 rounded-xl bg-orange-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 sm:gap-2 hover:bg-orange-700 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span className="sm:hidden">Mời</span>
              <span className="hidden sm:inline">Mời bạn</span>
            </button>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 bg-white/92 backdrop-blur-md border-b border-slate-200/90">
      <div className="max-w-6xl mx-auto h-16 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-8">
        {/* Zone 1: Official Chốt Kèo Brand Logo */}
        <button
          type="button"
          onClick={onNavigateHome}
          aria-label="Chốt Kèo — Về trang chủ"
          className="inline-flex items-center whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded-xl py-1"
        >
          <img
            src="/assets/aistudio/Logo_Ch_t_K_o_xanh_v_ng_vui_nh_n_79c43f92.webp"
            alt="Chốt Kèo"
            referrerPolicy="no-referrer"
            className="h-7 sm:h-10 w-auto object-contain"
          />
        </button>

        {/* Zone 2: Balanced Action Controls (Hướng dẫn · Tham gia · Tạo kèo mới · Đăng nhập / Avatar) */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {onOpenGuide && (
            <button
              type="button"
              onClick={onOpenGuide}
              title="Hướng dẫn nhanh"
              aria-label="Hướng dẫn nhanh"
              className={`relative min-h-[40px] min-w-[40px] sm:min-h-[42px] sm:px-3 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                highlightGuide
                  ? 'border-orange-300 bg-orange-50/85 text-orange-700 hover:bg-orange-100/80'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-orange-600'
              }`}
            >
              <HelpCircle className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">Hướng dẫn</span>
              {highlightGuide && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1 -right-1 flex h-2.5 w-2.5 pointer-events-none"
                >
                  <span className="animate-ping motion-reduce:animate-none absolute inline-flex h-full w-full rounded-full bg-orange-500 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-orange-600 ring-2 ring-white" />
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onNavigateJoin}
            className={`min-h-[40px] sm:min-h-[42px] px-2.5 sm:px-4 py-2 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center transition-all active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
              view.kind === 'join'
                ? 'bg-orange-50 text-orange-700 border-orange-300'
                : 'bg-white border-slate-300 text-slate-800 hover:border-slate-400 hover:bg-slate-50'
            }`}
          >
            Tham gia
          </button>

          <button
            type="button"
            onClick={onNavigateCreate}
            className="min-h-[40px] sm:min-h-[42px] px-2.5 sm:px-4 py-2 rounded-xl bg-orange-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-orange-700 active:scale-[0.98] transition-all shadow-xs whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
          >
            <Plus className="w-4 h-4 hidden sm:block shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Tạo kèo</span>
            <span className="hidden sm:inline">Tạo kèo mới</span>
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
                        onNavigateProfile('settings');
                      }}
                      className="w-full px-4 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 flex items-center gap-2.5 transition-colors"
                    >
                      <UserIcon className="w-4 h-4 text-slate-400" />
                      <span>Hồ sơ cá nhân</span>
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
                      <span>Lịch sử Chốt Kèo</span>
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
              className="min-h-[40px] sm:min-h-[42px] px-2.5 sm:px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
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
