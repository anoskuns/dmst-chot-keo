import { useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import { navigateTo, parseAdminRoute } from '../../lib/navigation';
import { AdminAccessDenied } from './AdminAccessDenied';
import { AdminCategoriesPage } from './AdminCategoriesPage';
import { AdminFeedbackPage } from './AdminFeedbackPage';
import { AdminLayout } from './AdminLayout';
import { AdminLoginPage } from './AdminLoginPage';
import { AdminOverviewPreview } from './AdminOverviewPreview';
import { AdminPlaceEditorPage } from './AdminPlaceEditorPage';
import { AdminPlacesPage } from './AdminPlacesPage';
import { AdminUsersPage } from './AdminUsersPage';
import { AdminVideosPage } from './AdminVideosPage';

interface AdminRouterProps {
  pathname: string;
}

export function AdminRouter({ pathname }: AdminRouterProps) {
  const { status } = useAdminAuth();
  const route = parseAdminRoute(pathname) ?? { page: 'dashboard' as const };

  // Route guard redirects
  useEffect(() => {
    if ((status === 'unauthenticated' || status === 'unconfigured') && route.page !== 'login') {
      navigateTo('/admin/login', true);
    } else if (status === 'authorized' && route.page === 'login') {
      navigateTo('/admin', true);
    }
  }, [status, route.page]);

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 text-slate-600">
        <Loader2 className="w-6 h-6 text-orange-600 animate-spin" />
        <p className="text-sm font-medium">Đang xác minh quyền quản trị...</p>
      </div>
    );
  }

  if (status === 'unconfigured' || status === 'unauthenticated') {
    return <AdminLoginPage />;
  }

  if (status === 'unauthorized') {
    return <AdminAccessDenied />;
  }

  // status === 'authorized'
  if (route.page === 'login') {
    return null;
  }

  if (route.page === 'categories') {
    return (
      <AdminLayout
        route={route}
        title="Danh mục, Khu vực & Tags"
        subtitle="Quản lý tập trung khu vực gợi ý, loại hoạt động và tag tìm kiếm đồng bộ với Supabase."
      >
        <AdminCategoriesPage />
      </AdminLayout>
    );
  }

  if (route.page === 'users') {
    return (
      <AdminLayout
        route={route}
        title="Tài khoản quản trị"
        subtitle="Phân quyền Super Admin / Editor / Viewer và quản lý trạng thái truy cập nội bộ."
      >
        <AdminUsersPage />
      </AdminLayout>
    );
  }

  if (route.page === 'places') {
    return (
      <AdminLayout
        route={route}
        title="Quản lý Địa điểm"
        subtitle="Thêm, chỉnh sửa, tải nhiều ảnh và xuất bản địa điểm cho hệ thống quẹt Tinder Chốt Kèo."
      >
        <AdminPlacesPage />
      </AdminLayout>
    );
  }

  if (route.page === 'place-new') {
    return (
      <AdminLayout
        route={route}
        title="Thêm địa điểm mới"
        subtitle="Điền thông tin chi tiết, chọn phân loại, tải hình ảnh và xuất bản địa điểm lên Supabase."
      >
        <AdminPlaceEditorPage />
      </AdminLayout>
    );
  }

  if (route.page === 'place-edit') {
    return (
      <AdminLayout
        route={route}
        title="Chi tiết & Chỉnh sửa địa điểm"
        subtitle="Cập nhật nội dung, thư viện hình ảnh, ảnh đại diện chính và trạng thái xuất bản."
      >
        <AdminPlaceEditorPage placeId={route.placeId} />
      </AdminLayout>
    );
  }

  if (route.page === 'videos') {
    return (
      <AdminLayout
        route={route}
        title="Quản lý Video Review"
        subtitle="Gắn video TikTok hoặc tải lên video MP4/WebM (dọc/ngang/vuông) cho từng địa điểm."
      >
        <AdminVideosPage />
      </AdminLayout>
    );
  }

  if (route.page === 'feedback') {
    return (
      <AdminLayout
        route={route}
        title="Khảo sát & Phản hồi Beta"
        subtitle="Phân tích trực quan mức độ hài lòng, điểm nghẽn thao tác, thiết bị và góp ý thực tế từ người dùng."
      >
        <AdminFeedbackPage />
      </AdminLayout>
    );
  }

  return (
    <AdminLayout
      route={route}
      title="Tổng quan hệ thống"
      subtitle="Theo dõi nhanh dữ liệu nội dung đang có trên Supabase và truy cập nhanh các phân hệ quản trị."
    >
      <AdminOverviewPreview />
    </AdminLayout>
  );
}
