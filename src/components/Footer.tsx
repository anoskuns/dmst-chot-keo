import { useState } from 'react';
import { ArrowUpRight, X } from 'lucide-react';

interface FooterProps {
  onNavigateHome: () => void;
  onNavigateCreate: () => void;
  onNavigateProfile: () => void;
  onOpenDemo: () => void;
}

export function Footer({
  onNavigateHome,
  onNavigateCreate,
  onNavigateProfile,
  onOpenDemo,
}: FooterProps) {
  const [legalDialog, setLegalDialog] = useState<'privacy' | 'terms' | null>(null);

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
                Nền tảng giúp nhóm bạn thống nhất thời gian, ngân sách riêng tư và địa điểm đi chơi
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
              </ul>
            </div>

            {/* Legal Placeholders */}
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
            <p>© {new Date().getFullYear()} Chốt Kèo. Bản quyền thuộc về Chốt Kèo.</p>
            <p>Hồ sơ cá nhân & lịch sử kèo được lưu an toàn qua Firebase.</p>
          </div>
        </div>
      </footer>

      {/* Clean Placeholder Notice Modal for Legal Links */}
      {legalDialog && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
          onClick={() => setLegalDialog(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-md w-full bg-white rounded-3xl border border-slate-200 p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4">
              <h2 className="text-lg font-bold text-slate-900">
                {legalDialog === 'privacy' ? 'Chính sách quyền riêng tư' : 'Điều khoản sử dụng'}
              </h2>
              <button
                type="button"
                onClick={() => setLegalDialog(null)}
                aria-label="Đóng"
                className="min-w-[36px] min-h-[36px] -mr-1 -mt-1 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100 inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">
              Nội dung chi tiết đang được hoàn thiện. Hiện tại, thông tin tài khoản và lịch sử chuyến
              đi của bạn trên Chốt Kèo chỉ hiển thị riêng cho chủ tài khoản và mức ngân sách cá nhân
              trong phòng không bao giờ hiển thị kèm tên cho thành viên khác.
            </p>
            <button
              type="button"
              onClick={() => setLegalDialog(null)}
              className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </>
  );
}
