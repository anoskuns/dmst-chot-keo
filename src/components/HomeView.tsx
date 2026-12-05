import {
  ArrowRight,
  CalendarDays,
  Image as ImageIcon,
  MapPin,
  Plus,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { ModeSwitcher } from './ModeSwitcher';

/**
 * HERO_IMAGE: Thay đường dẫn hoặc URL ảnh thật của bạn vào hằng số dưới đây
 * (ví dụ: '/images/hero-friends.jpg' hoặc URL ảnh nhóm bạn đi du lịch/vui chơi).
 * Tỷ lệ khuyến nghị: 4:3 (1200×900px) hoặc 5:4.
 */
export const HERO_IMAGE = '';

interface HomeViewProps {
  onCreateRoom: () => void;
  onJoinRoom: () => void;
  onSwitchToSolo: () => void;
}

export function HomeView({
  onCreateRoom,
  onJoinRoom,
  onSwitchToSolo,
}: HomeViewProps) {
  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-16 sm:pt-10 sm:pb-24 space-y-16 sm:space-y-20">
      {/* Mode Switcher (Strictly inside main page, never in TopBar) */}
      <ModeSwitcher
        mode="group"
        onChangeMode={(next) => {
          if (next === 'solo') onSwitchToSolo();
        }}
      />

      {/* Asymmetric Modern Hero Section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
        {/* Left Column: Dominant Typographic Anchor + Primary CTA */}
        <div className="lg:col-span-6 flex flex-col justify-center space-y-7">
          <div className="space-y-4">
            <h1 className="text-4xl sm:text-5xl lg:text-[3.35rem] font-extrabold tracking-tight text-slate-900 leading-[1.08] font-display [text-wrap:balance]">
              Chốt lịch, ngân sách & quán đi chơi trong một phòng
            </h1>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-lg">
              Không còn tin nhắn trôi dài. Cả nhóm chọn giờ rảnh, giữ kín mức chi riêng và quẹt tìm
              địa điểm hợp gu trong vài phút.
            </p>
          </div>

          {/* Primary Action Cluster (Tạo kèo mới + Tham gia kèo — NO Demo CTA here) */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              type="button"
              onClick={onCreateRoom}
              className="min-h-[52px] px-7 py-3.5 rounded-2xl bg-orange-600 text-white text-base font-semibold inline-flex items-center justify-center gap-2 hover:bg-orange-700 active:scale-[0.98] transition-all shadow-sm whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
              <span>Tạo kèo mới</span>
            </button>

            <button
              type="button"
              onClick={onJoinRoom}
              className="min-h-[52px] px-6 py-3.5 rounded-2xl bg-white border border-slate-300 text-slate-900 text-base font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-50 hover:border-slate-400 active:scale-[0.98] transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
            >
              <span>Tham gia kèo</span>
              <ArrowRight className="w-4 h-4 text-slate-500" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Right Column: Large Framed HERO_IMAGE Placeholder Slot */}
        <div className="lg:col-span-6 flex">
          <div className="relative w-full aspect-[4/3] lg:aspect-auto lg:min-h-[430px] rounded-[28px] overflow-hidden border border-slate-200 bg-slate-100 shadow-xs">
            {HERO_IMAGE ? (
              <img
                src={HERO_IMAGE}
                alt="Nhóm bạn vui chơi và gặp gỡ cùng Chốt Kèo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              /* Clean architectural placeholder ready for user's own HERO_IMAGE asset */
              <div
                data-placeholder="HERO_IMAGE"
                className="w-full h-full flex flex-col items-center justify-center p-8 text-center relative bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:22px_22px]"
              >
                <div className="max-w-xs space-y-3 bg-white/90 backdrop-blur-xs rounded-3xl border border-slate-200/90 px-6 py-7 shadow-xs">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center">
                    <ImageIcon className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-mono font-bold text-orange-600 tracking-wide">
                      HERO_IMAGE
                    </p>
                    <p className="text-sm font-bold text-slate-900">
                      Khu vực ảnh nhóm bạn đi chơi / du lịch
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      Tỷ lệ 4:3 · Khuyến nghị 1200×900px
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Clean 4-Step Editorial Feature Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-6 border-t border-slate-200 pt-10">
        <div className="space-y-2.5">
          <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center">
            <CalendarDays className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="text-sm font-bold text-slate-900">01. Heatmap giờ rảnh</h2>
        </div>

        <div className="space-y-2.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="text-sm font-bold text-slate-900">02. Ngân sách kín</h2>
        </div>

        <div className="space-y-2.5">
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
            <MapPin className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="text-sm font-bold text-slate-900">03. Quẹt địa điểm</h2>
        </div>

        <div className="space-y-2.5">
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center">
            <Users className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="text-sm font-bold text-slate-900">04. Chốt & lưu lịch sử</h2>
        </div>
      </section>
    </main>
  );
}
