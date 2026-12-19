import { useState } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Loader2, ShieldCheck, X } from 'lucide-react';
import { BRAND_ASSETS } from '../constants/brandAssets';
import { formatAuthError, useAuth } from '../contexts/AuthContext';
import { EmailPasswordAuthForm } from './EmailPasswordAuthForm';

interface AuthModalProps {
  reasonNotice?: string;
  onClose: () => void;
  onSuccess?: () => void;
}

export function GoogleMark({ className = 'w-5 h-5 shrink-0' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function AuthModal({ reasonNotice, onClose, onSuccess }: AuthModalProps) {
  const {
    signInWithGoogle,
    isFirebaseReady,
    missingFirebaseEnvVars,
    firebaseInitError,
    redirectAuthError,
    clearRedirectAuthError,
  } = useAuth();

  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isEmailBusy, setIsEmailBusy] = useState(false);
  const [googleError, setGoogleError] = useState('');

  const handleGoogleSignIn = async (preferRedirect = false) => {
    setGoogleError('');
    clearRedirectAuthError();
    setIsGoogleLoading(true);
    try {
      const mode = await signInWithGoogle({ preferRedirect });
      if (mode === 'popup') {
        onSuccess?.();
        onClose();
      }
    } catch (err) {
      setGoogleError(formatAuthError(err));
      setIsGoogleLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[820px] max-h-[92vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl grid grid-cols-1 md:grid-cols-12"
      >
        {/* Left Visual Story Panel (Desktop) */}
        <div className="hidden md:flex md:col-span-5 relative overflow-hidden bg-emerald-950 text-white p-7 flex-col justify-between">
          <div className="relative z-10">
            <img
              src={BRAND_ASSETS.logo}
              alt="Chốt Kèo"
              referrerPolicy="no-referrer"
              className="h-11 w-auto object-contain"
            />
          </div>

          <div className="relative z-10 flex items-center justify-center py-4">
            <img
              src={BRAND_ASSETS.mascotHero}
              alt="Lên kèo cùng bạn bè trên Chốt Kèo"
              referrerPolicy="no-referrer"
              className="h-56 w-auto object-contain drop-shadow-md select-none"
            />
            <img
              src={BRAND_ASSETS.badgeKeoThom}
              alt="Kèo thơm"
              referrerPolicy="no-referrer"
              className="w-24 h-auto object-contain absolute -bottom-1 right-1 rotate-6 drop-shadow-lg select-none pointer-events-none"
            />
          </div>

          <div className="relative z-10 space-y-2">
            <h3 className="text-xl font-extrabold font-display leading-snug [text-wrap:balance]">
              Chốt kèo realtime cực nhanh cùng hội bạn
            </h3>
            <p className="text-xs text-emerald-100/85 leading-relaxed">
              Đồng bộ phòng nhóm theo thời gian thực, lưu lịch sử Chốt Kèo và danh sách quán yêu
              thích trên mọi thiết bị.
            </p>
          </div>
        </div>

        {/* Right Action Panel */}
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden -mt-2 mb-1" />

            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="md:hidden mb-2">
                  <img
                    src={BRAND_ASSETS.logo}
                    alt="Chốt Kèo"
                    referrerPolicy="no-referrer"
                    className="h-9 w-auto object-contain"
                  />
                </div>
                <h2
                  id="auth-modal-title"
                  className="text-2xl font-extrabold text-slate-900 font-display"
                >
                  Đăng nhập Chốt Kèo
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Dùng Email & Mật khẩu hoặc tài khoản Google để tạo phòng, tham gia kèo và lưu
                  lịch sử chuyến đi.
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng cửa sổ đăng nhập"
                className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {reasonNotice && (
              <div className="rounded-2xl bg-orange-50 border border-orange-200 px-4 py-3 text-xs font-medium text-orange-950 leading-relaxed">
                {reasonNotice}
              </div>
            )}

            {!isFirebaseReady ? (
              <div
                role="alert"
                className="rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-2.5 text-amber-950"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-sm font-bold">Firebase chưa được cấu hình</p>
                    <p className="text-xs text-amber-900/90 leading-relaxed">
                      {firebaseInitError ||
                        'Cần nạp đầy đủ các biến môi trường Firebase (VITE_FIREBASE_*) trong Secrets hoặc .env.local để kích hoạt đăng nhập và phòng nhóm Realtime.'}
                    </p>
                  </div>
                </div>
                {missingFirebaseEnvVars.length > 0 && (
                  <p className="text-[11px] font-mono text-amber-900/80 bg-white/70 border border-amber-200/80 rounded-xl px-3 py-2 break-words">
                    Thiếu: {missingFirebaseEnvVars.join(', ')}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <EmailPasswordAuthForm
                  disabled={isGoogleLoading}
                  onBusyChange={setIsEmailBusy}
                  onSuccess={() => {
                    onSuccess?.();
                    onClose();
                  }}
                />

                <div className="flex items-center gap-3" role="separator" aria-label="Hoặc">
                  <div className="h-px flex-1 bg-slate-200" />
                  <span className="text-xs font-semibold text-slate-400">Hoặc</span>
                  <div className="h-px flex-1 bg-slate-200" />
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={isGoogleLoading || isEmailBusy}
                    onClick={() => void handleGoogleSignIn(false)}
                    className="w-full min-h-[48px] px-5 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-3 active:scale-[0.99] transition-all shadow-xs disabled:opacity-60"
                  >
                    {isGoogleLoading ? (
                      <Loader2 className="w-5 h-5 animate-spin text-white" />
                    ) : (
                      <span className="w-6 h-6 rounded-lg bg-white inline-flex items-center justify-center shrink-0">
                        <GoogleMark className="w-4 h-4" />
                      </span>
                    )}
                    <span>
                      {isGoogleLoading ? 'Đang kết nối Google...' : 'Đăng nhập với Google'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isGoogleLoading || isEmailBusy}
                    onClick={() => void handleGoogleSignIn(true)}
                    className="w-full min-h-[36px] px-3 py-1 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors disabled:opacity-50"
                  >
                    Đang mở trong Zalo/Facebook hoặc bị chặn popup? Đăng nhập trực tiếp
                  </button>
                </div>

                {(googleError || redirectAuthError) && (
                  <div
                    role="alert"
                    className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-800 leading-relaxed"
                  >
                    {googleError || redirectAuthError}
                  </div>
                )}
              </div>
            )}

            <ul className="space-y-1.5 pt-2 border-t border-slate-100 text-xs text-slate-600">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Tự động tạo hồ sơ và cho phép đổi biệt danh riêng trong nhóm</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Đồng bộ phòng nhóm realtime và lưu toàn bộ lịch sử Chốt Kèo</span>
              </li>
            </ul>
          </div>

          <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Xác thực an toàn qua Firebase Authentication · Hỗ trợ Email & Google.</span>
          </p>
        </div>
      </motion.div>
    </div>
  );
}
