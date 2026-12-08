import { useState } from 'react';
import { AlertTriangle, ArrowLeft, Loader2, ShieldCheck, Users } from 'lucide-react';
import { BRAND_ASSETS } from '../constants/brandAssets';
import { formatAuthError, useAuth } from '../contexts/AuthContext';
import { GoogleMark } from './AuthModal';

interface GoogleAuthGateProps {
  title: string;
  description: string;
  badgeText?: string;
  onSuccess?: () => void;
  onBackHome: () => void;
  onOpenDemo?: () => void;
}

export function GoogleAuthGate({
  title,
  description,
  badgeText,
  onSuccess,
  onBackHome,
  onOpenDemo,
}: GoogleAuthGateProps) {
  const {
    signInWithGoogle,
    isFirebaseReady,
    missingFirebaseEnvVars,
    firebaseInitError,
  } = useAuth();

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSignIn = async (preferRedirect = false) => {
    setError('');
    setIsLoading(true);
    try {
      const mode = await signInWithGoogle({ preferRedirect });
      if (mode === 'popup') {
        onSuccess?.();
      }
    } catch (err) {
      setError(formatAuthError(err));
      setIsLoading(false);
    }
  };

  return (
    <main className="max-w-lg mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex items-center justify-between gap-3">
          <img
            src={BRAND_ASSETS.logo}
            alt="Chốt Kèo"
            referrerPolicy="no-referrer"
            className="h-9 w-auto object-contain"
          />
          {badgeText && (
            <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-orange-700 bg-orange-50 border border-orange-200 px-3 py-1 rounded-lg">
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>{badgeText}</span>
            </span>
          )}
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold text-slate-900 font-display leading-snug">
            {title}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">{description}</p>
        </div>

        {!isFirebaseReady ? (
          <div
            role="alert"
            className="rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-2.5 text-amber-950"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-bold">Tính năng Phòng nhóm đang chờ cấu hình Firebase</p>
                <p className="text-xs text-amber-900/90 leading-relaxed">
                  {firebaseInitError ||
                    'Hãy nạp đầy đủ các biến VITE_FIREBASE_* vào Secrets (hoặc .env.local) để bật Đăng nhập Google và đồng bộ phòng realtime.'}
                </p>
              </div>
            </div>
            {missingFirebaseEnvVars.length > 0 && (
              <p className="text-[11px] font-mono text-amber-900/80 bg-white/75 border border-amber-200 rounded-xl px-3 py-2 break-words">
                Thiếu: {missingFirebaseEnvVars.join(', ')}
              </p>
            )}
            {onOpenDemo && (
              <button
                type="button"
                onClick={onOpenDemo}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-900 hover:bg-amber-950 text-white text-xs font-semibold transition-colors"
              >
                Trải nghiệm phòng Demo (DEMO-Q3) trước
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => void handleSignIn(false)}
              className="w-full min-h-[52px] px-5 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-3 active:scale-[0.99] transition-all shadow-xs disabled:opacity-60"
            >
              {isLoading ? (
                <Loader2 className="w-5 h-5 animate-spin text-white" />
              ) : (
                <span className="w-7 h-7 rounded-lg bg-white inline-flex items-center justify-center shrink-0">
                  <GoogleMark className="w-4 h-4" />
                </span>
              )}
              <span>
                {isLoading ? 'Đang chuyển tới Google...' : 'Đăng nhập với Google để tiếp tục'}
              </span>
            </button>

            <button
              type="button"
              disabled={isLoading}
              onClick={() => void handleSignIn(true)}
              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors disabled:opacity-50"
            >
              Dùng trình duyệt trong Zalo/Facebook? Đăng nhập trực tiếp không cần popup
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-800 leading-relaxed"
          >
            {error}
          </div>
        )}

        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[40px] px-3 py-2 -ml-3 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 inline-flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay về trang chủ</span>
          </button>

          <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Google Sign-In an toàn</span>
          </span>
        </div>
      </div>
    </main>
  );
}
