import { FormEvent, useState } from 'react';
import { AlertCircle, ArrowLeft, Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck } from 'lucide-react';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import { navigateTo } from '../../lib/navigation';
import { isSupabaseConfigured } from '../../lib/supabase';

const BRAND_LOGO = '/assets/aistudio/Logo_Ch_t_K_o_xanh_v_ng_vui_nh_n_79c43f92.webp';

export function AdminLoginPage() {
  const { signIn, authError } = useAdminAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setLocalError('Vui lòng nhập đầy đủ email và mật khẩu quản trị.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await signIn(trimmedEmail, password);
      if (!result.ok && result.error) {
        setLocalError(result.error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-10">
      <div className="w-full max-w-md mx-auto">
        <div className="mb-6 flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigateTo('/')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors min-h-10"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Về trang Chốt Kèo</span>
          </button>
          <span className="text-xs font-medium text-slate-500">Khu vực nội bộ</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="flex items-center gap-3 mb-6">
            <img
              src={BRAND_LOGO}
              alt="Chốt Kèo"
              referrerPolicy="no-referrer"
              className="h-10 w-auto object-contain shrink-0"
            />
            <div className="border-l border-slate-200 pl-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-orange-600">
                Admin Dashboard
              </p>
              <h1 className="text-lg font-bold text-slate-900 leading-tight">
                Đăng nhập quản trị
              </h1>
            </div>
          </div>

          {!isSupabaseConfigured ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <p className="font-semibold">Chưa cấu hình kết nối Supabase</p>
              </div>
              <p className="text-amber-800 leading-relaxed">
                Để đăng nhập Admin Dashboard, vui lòng khai báo biến môi trường trong dự án:
              </p>
              <ul className="space-y-1 font-mono text-xs bg-white/80 border border-amber-200 rounded-lg p-3 text-slate-800">
                <li>VITE_SUPABASE_URL</li>
                <li>VITE_SUPABASE_PUBLISHABLE_KEY</li>
              </ul>
              <p className="text-xs text-amber-800">
                Sau khi thiết lập biến môi trường và chạy SQL Migration ở Giai đoạn 1, hãy tải lại
                trang này.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {displayError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
                >
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{displayError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="admin-email"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Email quản trị
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@chotkeo.vn"
                    disabled={submitting}
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 disabled:bg-slate-50"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Mật khẩu
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu quản trị"
                    disabled={submitting}
                    className="w-full h-11 pl-10 pr-11 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 disabled:bg-slate-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed mt-2"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang xác thực...</span>
                  </>
                ) : (
                  <span>Đăng nhập quản trị</span>
                )}
              </button>
            </form>
          )}

          <div className="mt-6 pt-5 border-t border-slate-100 flex items-start gap-2.5 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Chỉ tài khoản được Super Admin cấp quyền trong bảng{' '}
              <span className="font-mono text-slate-700">admin_profiles</span> mới có thể truy cập.
              Không hỗ trợ tự đăng ký công khai.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
