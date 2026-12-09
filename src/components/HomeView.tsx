import {
  ArrowRight,
  CalendarDays,
  Map as MapIcon,
  MapPin,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { BRAND_ASSETS } from '../constants/brandAssets';
import { ModeSwitcher } from './ModeSwitcher';

/**
 * HERO_IMAGE: Nếu muốn thay ảnh chụp nhóm thật, điền URL ảnh tại đây.
 * Khi để trống, trang chủ sẽ hiển thị bộ minh họa chính thức của Chốt Kèo.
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
              Không còn tin nhắn trôi dài. Cả nhóm chọn giờ rảnh, giữ kín mức chi riêng, quẹt tìm
              địa điểm hợp gu và lên lịch trình chi tiết trong vài phút.
            </p>
          </div>

          {/* Primary Action Cluster */}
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

        {/* Right Column: Clean Editorial Brand Showcase using Official Assets */}
        <div className="lg:col-span-6 flex">
          <div className="relative w-full aspect-[4/3] lg:aspect-auto lg:min-h-[420px] rounded-[28px] overflow-hidden border border-slate-200 bg-emerald-50/55 flex items-center justify-center p-6 sm:p-8">
            {HERO_IMAGE ? (
              <img
                src={HERO_IMAGE}
                alt="Nhóm bạn vui chơi và gặp gỡ cùng Chốt Kèo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="relative w-full h-full flex items-center justify-center gap-2 sm:gap-4 min-w-0">
                <img
                  src={BRAND_ASSETS.mascotHero}
                  alt="Nhân vật Chốt Kèo sẵn sàng lên kèo cùng nhóm bạn"
                  referrerPolicy="no-referrer"
                  className="max-w-[58%] h-56 sm:h-80 lg:h-[340px] w-auto object-contain drop-shadow-sm select-none"
                />
                <img
                  src={BRAND_ASSETS.phoneVote}
                  alt="Bình chọn và chốt lịch trực quan trên điện thoại"
                  referrerPolicy="no-referrer"
                  className="max-w-[44%] h-40 sm:h-56 lg:h-64 w-auto object-contain drop-shadow-sm select-none -ml-4 sm:-ml-4 mt-8"
                />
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
            <MapIcon className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="text-sm font-bold text-slate-900">04. Lập lịch trình</h2>
        </div>
      </section>
    </main>
  );
}
