import { FormEvent, useId, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail, User as UserIcon } from 'lucide-react';
import { formatAuthError, useAuth } from '../contexts/AuthContext';

export type EmailAuthMode = 'login' | 'signup' | 'reset';

interface EmailPasswordAuthFormProps {
  onSuccess?: () => void;
  disabled?: boolean;
  onBusyChange?: (busy: boolean) => void;
}

export function EmailPasswordAuthForm({
  onSuccess,
  disabled = false,
  onBusyChange,
}: EmailPasswordAuthFormProps) {
  const { signInWithEmail, signUpWithEmail, sendPasswordReset } = useAuth();
  const idPrefix = useId();

  const [mode, setMode] = useState<EmailAuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [resetSentMessage, setResetSentMessage] = useState('');

  const isBusy = disabled || isSubmitting;

  const switchMode = (nextMode: EmailAuthMode) => {
    setMode(nextMode);
    setError('');
    setResetSentMessage('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isBusy) return;

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Vui lòng nhập địa chỉ email.');
      return;
    }

    if (mode === 'signup' && !displayName.trim()) {
      setError('Vui lòng nhập tên hiển thị của bạn.');
      return;
    }

    if (mode !== 'reset' && !password) {
      setError('Vui lòng nhập mật khẩu.');
      return;
    }

    if (mode === 'signup' && password.length < 6) {
      setError('Mật khẩu cần ít nhất 6 ký tự.');
      return;
    }

    setError('');
    setResetSentMessage('');
    setIsSubmitting(true);
    onBusyChange?.(true);

    try {
      if (mode === 'login') {
        await signInWithEmail(cleanEmail, password);
        onSuccess?.();
      } else if (mode === 'signup') {
        await signUpWithEmail(displayName.trim(), cleanEmail, password);
        onSuccess?.();
      } else {
        await sendPasswordReset(cleanEmail);
        setResetSentMessage(
          `Đã gửi liên kết đặt lại mật khẩu tới ${cleanEmail}. Hãy kiểm tra cả hộp thư rác (Spam).`
        );
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setIsSubmitting(false);
      onBusyChange?.(false);
    }
  };

  const submitLabel =
    mode === 'login'
      ? isSubmitting
        ? 'Đang đăng nhập...'
        : 'Đăng nhập'
      : mode === 'signup'
        ? isSubmitting
          ? 'Đang tạo tài khoản...'
          : 'Tạo tài khoản'
        : isSubmitting
          ? 'Đang gửi liên kết...'
          : 'Gửi liên kết đặt lại mật khẩu';

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      {mode === 'signup' && (
        <div className="space-y-1.5">
          <label
            htmlFor={`${idPrefix}-name`}
            className="block text-xs font-semibold text-slate-700"
          >
            Tên hiển thị
          </label>
          <div className="relative">
            <UserIcon
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id={`${idPrefix}-name`}
              type="text"
              required
              disabled={isBusy}
              value={displayName}
              onChange={(e) => {
                setDisplayName(e.target.value);
                if (error) setError('');
              }}
              placeholder="Ví dụ: Minh Khôi"
              autoComplete="name"
              maxLength={40}
              className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 disabled:bg-slate-50 disabled:opacity-70"
            />
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <label
          htmlFor={`${idPrefix}-email`}
          className="block text-xs font-semibold text-slate-700"
        >
          Email
        </label>
        <div className="relative">
          <Mail
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id={`${idPrefix}-email`}
            type="email"
            required
            disabled={isBusy}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (error) setError('');
            }}
            placeholder="nhapemail@example.com"
            autoComplete="email"
            className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 disabled:bg-slate-50 disabled:opacity-70"
          />
        </div>
      </div>

      {mode !== 'reset' && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={`${idPrefix}-password`}
              className="block text-xs font-semibold text-slate-700"
            >
              Mật khẩu
            </label>
            {mode === 'login' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => switchMode('reset')}
                className="text-xs font-semibold text-orange-600 hover:text-orange-700 transition-colors disabled:opacity-50"
              >
                Quên mật khẩu?
              </button>
            )}
          </div>
          <div className="relative">
            <Lock
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id={`${idPrefix}-password`}
              type={showPassword ? 'text' : 'password'}
              required
              disabled={isBusy}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError('');
              }}
              placeholder={mode === 'signup' ? 'Tối thiểu 6 ký tự' : 'Nhập mật khẩu của bạn'}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              minLength={mode === 'signup' ? 6 : undefined}
              className="w-full min-h-[46px] pl-10 pr-11 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 disabled:bg-slate-50 disabled:opacity-70"
            />
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              className="w-10 h-10 absolute right-1 top-1/2 -translate-y-1/2 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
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

      {resetSentMessage && (
        <div
          role="status"
          className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-900 leading-relaxed flex items-start gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{resetSentMessage}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={isBusy}
        className="w-full min-h-[48px] px-5 py-2.5 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.99] transition-all shadow-xs disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
      >
        {isSubmitting && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
        <span>{submitLabel}</span>
      </button>

      <div className="flex items-center justify-center gap-1.5 text-xs text-slate-600 pt-0.5">
        {mode === 'login' ? (
          <>
            <span>Chưa có tài khoản?</span>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => switchMode('signup')}
              className="font-semibold text-orange-600 hover:text-orange-700 transition-colors disabled:opacity-50"
            >
              Đăng ký ngay
            </button>
          </>
        ) : (
          <>
            <span>Đã có tài khoản?</span>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => switchMode('login')}
              className="font-semibold text-orange-600 hover:text-orange-700 transition-colors disabled:opacity-50"
            >
              Quay lại đăng nhập
            </button>
          </>
        )}
      </div>
    </form>
  );
}
