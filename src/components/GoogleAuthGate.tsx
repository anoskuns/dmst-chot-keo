import { useState } from 'react';
import { AlertTriangle, ArrowLeft, CheckCircle2, Loader2, ShieldCheck, Users } from 'lucide-react';
import { BRAND_ASSETS } from '../constants/brandAssets';
import { formatAuthError, useAuth } from '../contexts/AuthContext';
import { GoogleMark } from './AuthModal';
import { EmailPasswordAuthForm } from './EmailPasswordAuthForm';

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
  const [isEmailBusy, setIsEmailBusy] = useState(false);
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
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-14">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left Visual Story Panel (Desktop) */}
        <div className="hidden md:flex md:col-span-5 relative overflow-hidden bg-emerald-950 text-white p-7 flex-col justify-between">
          <div className="relative z-10 flex items-center justify-between gap-2">
            <img
              src={BRAND_ASSETS.logo}
              alt="Chốt Kèo"
              referrerPolicy="no-referrer"
              className="h-10 w-auto object-contain"
            />
            {badgeText && (
              <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-amber-200 bg-white/10 border border-white/15 px-2.5 py-1 rounded-lg">
                <Users className="w-3 h-3 shrink-0" />
                <span>{badgeText}</span>
              </span>
            )}
          </div>

          <div className="relative z-10 flex items-center justify-center py-5">
            <img
              src={BRAND_ASSETS.phoneVote}
              alt="Cả nhóm bình chọn và bấm nút Chốt kèo realtime trên điện thoại"
              referrerPolicy="no-referrer"
              className="h-60 w-auto object-contain drop-shadow-xl select-none"
            />
            <img
              src={BRAND_ASSETS.badgeFullTeam}
              alt="Full Team"
              referrerPolicy="no-referrer"
              className="w-28 h-auto object-contain absolute -bottom-1 right-0 -rotate-3 drop-shadow-lg select-none pointer-events-none"
            />
          </div>

          <div className="relative z-10 space-y-2.5">
            <h2 className="text-lg font-extrabold font-display leading-snug [text-wrap:balance]">
              Một phòng chung cho cả nhóm — rõ lịch, kín ví, hợp gu
            </h2>
            <ul className="space-y-1.5 text-xs text-emerald-100/90">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Đồng bộ lượt quẹt & chốt địa điểm realtime</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Tự lưu lịch sử phòng để mở lại bất cứ lúc nào</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Right Action Panel */}
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-5">
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3 md:hidden">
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

            <div className="space-y-1.5">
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
                        'Hãy nạp đầy đủ các biến VITE_FIREBASE_* vào Secrets (hoặc .env.local) để bật đăng nhập và đồng bộ phòng realtime.'}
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
              <div className="space-y-4">
                <EmailPasswordAuthForm
                  disabled={isLoading}
                  onBusyChange={setIsEmailBusy}
                  onSuccess={onSuccess}
                />

                <div className="flex items-center gap-3" role="separator" aria-label="Hoặc">
                  <div className="h-px flex-1 bg-slate-200" />
                  <span className="text-xs font-semibold text-slate-400">Hoặc</span>
                  <div className="h-px flex-1 bg-slate-200" />
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={isLoading || isEmailBusy}
                    onClick={() => void handleSignIn(false)}
                    className="w-full min-h-[48px] px-5 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-3 active:scale-[0.99] transition-all shadow-xs disabled:opacity-60"
                  >
                    {isLoading ? (
                      <Loader2 className="w-5 h-5 animate-spin text-white" />
                    ) : (
                      <span className="w-6 h-6 rounded-lg bg-white inline-flex items-center justify-center shrink-0">
                        <GoogleMark className="w-4 h-4" />
                      </span>
                    )}
                    <span>
                      {isLoading ? 'Đang chuyển tới Google...' : 'Đăng nhập với Google'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isLoading || isEmailBusy}
                    onClick={() => void handleSignIn(true)}
                    className="w-full min-h-[36px] px-3 py-1 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors disabled:opacity-50"
                  >
                    Dùng trình duyệt trong Zalo/Facebook? Đăng nhập trực tiếp không cần popup
                  </button>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-800 leading-relaxed"
                  >
                    {error}
                  </div>
                )}
              </div>
            )}
          </div>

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
              <span>Xác thực an toàn · Email & Google</span>
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}
