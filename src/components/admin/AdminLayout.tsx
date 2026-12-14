import { ReactNode, useState } from 'react';
import {
  ArrowLeft,
  Eye,
  FolderTree,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquareText,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import { navigateTo } from '../../lib/navigation';
import { ADMIN_ROLE_LABELS, AdminRoute } from '../../types/admin';

const BRAND_LOGO = '/assets/aistudio/Logo_Ch_t_K_o_xanh_v_ng_vui_nh_n_79c43f92.webp';

interface AdminLayoutProps {
  route: AdminRoute;
  title: string;
  subtitle?: string;
  headerActions?: ReactNode;
  children: ReactNode;
}

interface NavItem {
  key: string;
  label: string;
  path: string;
  icon: typeof LayoutDashboard;
  activePages: AdminRoute['page'][];
  superAdminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    key: 'dashboard',
    label: 'Tổng quan',
    path: '/admin',
    icon: LayoutDashboard,
    activePages: ['dashboard'],
  },
  {
    key: 'places',
    label: 'Địa điểm',
    path: '/admin/places',
    icon: MapPin,
    activePages: ['places', 'place-new', 'place-edit'],
  },
  {
    key: 'videos',
    label: 'Video Review',
    path: '/admin/videos',
    icon: Video,
    activePages: ['videos'],
  },
  {
    key: 'categories',
    label: 'Danh mục & Khu vực',
    path: '/admin/categories',
    icon: FolderTree,
    activePages: ['categories'],
  },
  {
    key: 'feedback',
    label: 'Khảo sát người dùng',
    path: '/admin/feedback',
    icon: MessageSquareText,
    activePages: ['feedback'],
  },
  {
    key: 'users',
    label: 'Tài khoản Admin',
    path: '/admin/users',
    icon: Users,
    activePages: ['users'],
    superAdminOnly: true,
  },
];

export function AdminLayout({
  route,
  title,
  subtitle,
  headerActions,
  children,
}: AdminLayoutProps) {
  const { adminProfile, role, isSuperAdmin, signOut } = useAdminAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const visibleNavItems = NAV_ITEMS.filter((item) => !item.superAdminOnly || isSuperAdmin);

  const handleNav = (path: string) => {
    setDrawerOpen(false);
    navigateTo(path);
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      navigateTo('/admin/login', true);
    } finally {
      setSigningOut(false);
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => handleNav('/admin')}
          className="flex items-center gap-2.5 text-left"
        >
          <img
            src={BRAND_LOGO}
            alt="Chốt Kèo"
            referrerPolicy="no-referrer"
            className="h-8 w-auto object-contain shrink-0"
          />
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 border-l border-slate-200 pl-2.5">
            Admin
          </span>
        </button>

        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          aria-label="Đóng menu"
          className="lg:hidden h-10 w-10 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Điều hướng quản trị">
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.activePages.includes(route.page);
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => handleNav(item.path)}
              className={`w-full min-h-11 px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors text-left ${
                isActive
                  ? 'bg-orange-50 text-orange-700 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${isActive ? 'text-orange-600' : 'text-slate-400'}`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 space-y-1 shrink-0">
        <button
          type="button"
          onClick={() => handleNav('/')}
          className="w-full min-h-10 px-3.5 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 flex items-center gap-2.5 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 text-slate-400 shrink-0" />
          <span className="truncate">Về trang Chốt Kèo</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile / Tablet Drawer */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[82vw] h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Mở menu quản trị"
              className="lg:hidden h-10 w-10 inline-flex items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <span>Admin</span>
                <span>/</span>
                <span className="text-slate-700 font-medium truncate">{title}</span>
              </div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate leading-tight">
                {title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <div className="hidden sm:block text-right">
              <p className="text-sm font-semibold text-slate-900 leading-tight">
                {adminProfile?.display_name || adminProfile?.email || 'Admin'}
              </p>
              <p className="text-xs text-slate-500 leading-tight mt-0.5">
                {role ? ADMIN_ROLE_LABELS[role] : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <LogOut className="w-4 h-4 text-slate-500" />
              <span className="hidden sm:inline">Đăng xuất</span>
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
          {role === 'viewer' && (
            <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
              <Eye className="w-4 h-4 text-slate-500 shrink-0" />
              <span>
                Tài khoản đang ở quyền <strong>Chỉ xem (Viewer)</strong> — bạn có thể tra cứu dữ
                liệu nhưng không thể thêm, sửa hoặc xóa.
              </span>
            </div>
          )}

          {(subtitle || headerActions) && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {subtitle ? (
                <p className="text-sm text-slate-600">{subtitle}</p>
              ) : (
                <div />
              )}
              {headerActions && (
                <div className="flex items-center gap-2 shrink-0">{headerActions}</div>
              )}
            </div>
          )}

          {children}
        </main>
      </div>
    </div>
  );
}
