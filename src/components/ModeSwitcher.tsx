import { User, Users } from 'lucide-react';
import { AppMode } from '../types/room';

interface ModeSwitcherProps {
  mode: AppMode;
  onChangeMode: (nextMode: AppMode) => void;
}

export function ModeSwitcher({ mode, onChangeMode }: ModeSwitcherProps) {
  return (
    <div
      role="tablist"
      aria-label="Chuyển chế độ Cá nhân hoặc Nhóm"
      className="inline-flex items-center p-1 bg-slate-200/80 rounded-2xl"
    >
      <button
        type="button"
        role="tab"
        aria-selected={mode === 'group'}
        onClick={() => onChangeMode('group')}
        className={`min-h-[44px] px-4 sm:px-5 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
          mode === 'group'
            ? 'bg-white text-slate-900 shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Đi cùng nhóm</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={mode === 'solo'}
        onClick={() => onChangeMode('solo')}
        className={`min-h-[44px] px-4 sm:px-5 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
          mode === 'solo'
            ? 'bg-orange-600 text-white shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <User className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Đi cá nhân</span>
      </button>
    </div>
  );
}
