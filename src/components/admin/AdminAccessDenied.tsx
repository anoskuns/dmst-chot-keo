import { ArrowLeft, LogOut, ShieldAlert } from 'lucide-react';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import { navigateTo } from '../../lib/navigation';

export function AdminAccessDenied() {
  const { session, adminProfile, authError, signOut } = useAdminAuth();

  const isDisabledAccount = Boolean(adminProfile && !adminProfile.is_active);

  const handleSignOut = async () => {
    await signOut();
    navigateTo('/admin/login', true);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-center">
        <div className="w-12 h-12 rounded-xl bg-red-50 border border-red-100 text-red-600 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-6 h-6" />
        </div>

        <h1 className="text-xl font-bold text-slate-900">Không có quyền truy cập</h1>

        <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
          {isDisabledAccount
            ? 'Tài khoản quản trị này hiện đang bị tạm khóa (is_active = false). Vui lòng liên hệ Super Admin để kích hoạt lại.'
            : 'Tài khoản của bạn chưa được cấp quyền trong danh sách quản trị viên (admin_profiles) của Chốt Kèo.'}
        </p>

        {session?.user?.email && (
          <div className="mt-4 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-600">
            Đang đăng nhập bằng:{' '}
            <span className="font-mono font-medium text-slate-900">{session.user.email}</span>
          </div>
        )}

        {authError && (
          <p className="mt-3 text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
            {authError}
          </p>
        )}

        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full sm:w-auto h-10 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" />
            <span>Đăng xuất</span>
          </button>
          <button
            type="button"
            onClick={() => navigateTo('/')}
            className="w-full sm:w-auto h-10 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Về trang Chốt Kèo</span>
          </button>
        </div>
      </div>
    </div>
  );
}
