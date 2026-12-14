import { useEffect, useState } from 'react';
import { ArrowUpRight, FileText, Mail, MessageSquareText, ShieldCheck, X } from 'lucide-react';
import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_OPERATOR_NAME,
  PRIVACY_POLICY_DOC,
  TERMS_OF_SERVICE_DOC,
} from '../constants/legalContent';

interface FooterProps {
  onNavigateHome: () => void;
  onNavigateCreate: () => void;
  onNavigateProfile: () => void;
  onOpenDemo: () => void;
  onOpenFeedback?: () => void;
}

export function Footer({
  onNavigateHome,
  onNavigateCreate,
  onNavigateProfile,
  onOpenDemo,
  onOpenFeedback,
}: FooterProps) {
  const [legalDialog, setLegalDialog] = useState<'privacy' | 'terms' | null>(null);

  useEffect(() => {
    if (!legalDialog) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLegalDialog(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [legalDialog]);

  const activeDoc =
    legalDialog === 'privacy'
      ? PRIVACY_POLICY_DOC
      : legalDialog === 'terms'
        ? TERMS_OF_SERVICE_DOC
        : null;

  return (
    <>
      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10">
            {/* Brand & Short Description */}
            <div className="lg:col-span-5 space-y-3">
              <button
                type="button"
                onClick={onNavigateHome}
                aria-label="Chốt Kèo — Về trang chủ"
                className="inline-flex items-center text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded-xl"
              >
                <img
                  src="/assets/aistudio/Logo_Ch_t_K_o_xanh_v_ng_vui_nh_n_79c43f92.webp"
                  alt="Chốt Kèo"
                  referrerPolicy="no-referrer"
                  className="h-10 w-auto object-contain"
                />
              </button>
              <p className="text-sm text-slate-500 leading-relaxed max-w-sm">
                Nền tảng giúp nhóm bạn thống nhất thời gian, ngân sách của bạn và địa điểm đi chơi
                nhanh gọn trong một phòng duy nhất.
              </p>
            </div>

            {/* Navigation Links */}
            <div className="lg:col-span-2 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 tracking-wide">Điều hướng</h3>
              <ul className="space-y-2 text-sm text-slate-600">
                <li>
                  <button
                    type="button"
                    onClick={onNavigateHome}
                    className="hover:text-orange-600 transition-colors"
                  >
                    Trang chủ
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={onNavigateCreate}
                    className="hover:text-orange-600 transition-colors"
                  >
                    Tạo kèo
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={onNavigateProfile}
                    className="hover:text-orange-600 transition-colors"
                  >
                    Hồ sơ
                  </button>
                </li>
              </ul>
            </div>

            {/* Demo Mode Entry (Strictly in Footer) */}
            <div className="lg:col-span-3 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 tracking-wide">Khám phá</h3>
              <ul className="space-y-2 text-sm text-slate-600">
                <li>
                  <button
                    type="button"
                    onClick={onOpenDemo}
                    className="inline-flex items-center gap-1 font-semibold text-orange-600 hover:text-orange-700 transition-colors"
                  >
                    <span>Trải nghiệm phòng Demo</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                </li>
                {onOpenFeedback && (
                  <li>
                    <button
                      type="button"
                      onClick={onOpenFeedback}
                      className="inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-orange-600 transition-colors"
                    >
                      <MessageSquareText className="w-4 h-4 shrink-0" />
                      <span>Góp ý cải thiện (45s)</span>
                    </button>
                  </li>
                )}
              </ul>
            </div>

            {/* Legal Documents */}
            <div className="lg:col-span-2 space-y-3">
              <h3 className="text-xs font-bold text-slate-900 tracking-wide">Pháp lý</h3>
              <ul className="space-y-2 text-sm text-slate-600">
                <li>
                  <button
                    type="button"
                    onClick={() => setLegalDialog('privacy')}
                    className="hover:text-slate-900 transition-colors text-left"
                  >
                    Chính sách quyền riêng tư
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setLegalDialog('terms')}
                    className="hover:text-slate-900 transition-colors text-left"
                  >
                    Điều khoản sử dụng
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-500">
            <p>© {new Date().getFullYear()} Chốt Kèo. Bản quyền thuộc về {LEGAL_OPERATOR_NAME}.</p>
          </div>
        </div>
      </footer>

      {/* Detailed Legal Modal (Privacy Policy & Terms of Service) */}
      {activeDoc && legalDialog && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-dialog-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setLegalDialog(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-2xl max-h-[88vh] bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Fixed Header + Tab Switcher */}
            <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-slate-200 space-y-3 shrink-0">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    {legalDialog === 'privacy' ? (
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                    ) : (
                      <FileText className="w-4 h-4 shrink-0" />
                    )}
                    <span>Hiệu lực từ {activeDoc.effectiveDate}</span>
                  </div>
                  <h2
                    id="legal-dialog-title"
                    className="text-lg sm:text-xl font-extrabold text-slate-900 font-display"
                  >
                    {activeDoc.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {activeDoc.subtitle}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setLegalDialog(null)}
                  aria-label="Đóng cửa sổ pháp lý"
                  className="min-w-[40px] min-h-[40px] -mr-2 -mt-1 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100 inline-flex items-center justify-center shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div
                role="tablist"
                aria-label="Chuyển đổi tài liệu pháp lý"
                className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={legalDialog === 'privacy'}
                  onClick={() => setLegalDialog('privacy')}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    legalDialog === 'privacy'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Chính sách quyền riêng tư
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={legalDialog === 'terms'}
                  onClick={() => setLegalDialog('terms')}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    legalDialog === 'terms'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Điều khoản sử dụng
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="px-5 sm:px-6 py-5 overflow-y-auto space-y-5 text-sm text-slate-700 leading-relaxed">
              {activeDoc.sections.map((section) => (
                <section key={section.title} className="space-y-2">
                  <h3 className="text-sm font-bold text-slate-900">{section.title}</h3>
                  {section.paragraphs?.map((para, idx) => (
                    <p key={idx} className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {para}
                    </p>
                  ))}
                  {section.bullets && section.bullets.length > 0 && (
                    <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-600">
                      {section.bullets.map((item, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {item}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}

              {/* Contact Strip */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5">
                  <p className="font-bold text-slate-900">{LEGAL_OPERATOR_NAME}</p>
                  <p className="text-slate-600">
                    Hỗ trợ người dùng & tiếp nhận yêu cầu liên quan tới dữ liệu cá nhân.
                  </p>
                </div>
                <a
                  href={`mailto:${LEGAL_CONTACT_EMAIL}`}
                  className="inline-flex items-center gap-1.5 font-mono font-semibold text-orange-600 hover:text-orange-700 whitespace-nowrap shrink-0"
                >
                  <Mail className="w-3.5 h-3.5 shrink-0" />
                  <span>{LEGAL_CONTACT_EMAIL}</span>
                </a>
              </div>
            </div>

            {/* Fixed Footer */}
            <div className="px-5 sm:px-6 py-4 border-t border-slate-200 bg-white shrink-0">
              <button
                type="button"
                onClick={() => setLegalDialog(null)}
                className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
              >
                Tôi đã đọc và hiểu
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
