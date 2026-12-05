import { FormEvent, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Minus, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { BRAND_ASSETS } from '../../constants/brandAssets';
import {
  MemberRecord,
  PackingCategoryId,
  PackingItem,
  RoomData,
  TripPlannerData,
} from '../../types/room';
import {
  generateSuggestedPackingList,
  PACKING_CATEGORIES,
  PACKING_QUICK_CATALOG,
  QuickPackingOption,
} from '../../utils/tripPlanner';

interface PackingTabProps {
  room: RoomData;
  planner: TripPlannerData;
  currentMember: MemberRecord;
  canEditStructure: boolean;
  onUpdatePlanner: (updater: (prev: TripPlannerData) => TripPlannerData) => void;
}

export function PackingTab({
  room,
  planner,
  canEditStructure,
  onUpdatePlanner,
}: PackingTabProps) {
  const [activeCategory, setActiveCategory] = useState<'all' | PackingCategoryId>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'missing' | 'checked'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showQuickPick, setShowQuickPick] = useState(true);

  const totalCount = planner.packingList.length;
  const checkedCount = planner.packingList.filter((i) => i.checked).length;
  const pct = totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;

  const existingNameMap = useMemo(() => {
    const map = new Map<string, PackingItem>();
    for (const item of planner.packingList) {
      map.set(item.name.trim().toLowerCase(), item);
    }
    return map;
  }, [planner.packingList]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  // Quick-pick options filtered by category + search, prioritized by destination context
  const quickPickOptions = useMemo(() => {
    const areaLower = planner.area.toLowerCase();
    const isCold = areaLower.includes('đà lạt') || areaLower.includes('da lat') || areaLower.includes('sapa');
    const isBeach =
      areaLower.includes('vũng tàu') ||
      areaLower.includes('vung tau') ||
      areaLower.includes('phú quốc') ||
      areaLower.includes('nha trang') ||
      areaLower.includes('biển');

    return PACKING_QUICK_CATALOG.filter((opt) => {
      if (activeCategory !== 'all' && opt.category !== activeCategory) return false;
      if (normalizedQuery && !opt.name.toLowerCase().includes(normalizedQuery)) return false;
      return true;
    }).sort((a, b) => {
      const score = (opt: QuickPackingOption) => {
        if (isCold && opt.tags?.includes('cold')) return 2;
        if (isBeach && opt.tags?.includes('beach')) return 2;
        return 0;
      };
      return score(b) - score(a);
    });
  }, [activeCategory, normalizedQuery, planner.area]);

  // Active packing list filtered by category + status + search
  const filteredChecklist = useMemo(() => {
    return planner.packingList.filter((item) => {
      if (activeCategory !== 'all' && item.category !== activeCategory) return false;
      if (statusFilter === 'missing' && item.checked) return false;
      if (statusFilter === 'checked' && !item.checked) return false;
      if (normalizedQuery && !item.name.toLowerCase().includes(normalizedQuery)) return false;
      return true;
    });
  }, [planner.packingList, activeCategory, statusFilter, normalizedQuery]);

  const exactMatchExists = normalizedQuery.length > 0 && existingNameMap.has(normalizedQuery);

  const handleToggleQuickOption = (opt: QuickPackingOption) => {
    const key = opt.name.trim().toLowerCase();
    const existing = existingNameMap.get(key);
    if (existing) {
      // Remove if unselected via quick-pick
      onUpdatePlanner((prev) => ({
        ...prev,
        packingList: prev.packingList.filter((i) => i.id !== existing.id),
      }));
      return;
    }

    const newItem: PackingItem = {
      id: `pack-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      name: opt.name,
      category: opt.category,
      quantity: opt.defaultQty ?? (opt.name === 'Quần áo' ? Math.max(1, planner.numDays) : 1),
      checked: false,
      assigneeName: '',
      isSuggested: true,
    };
    onUpdatePlanner((prev) => ({
      ...prev,
      packingList: [...prev.packingList, newItem],
    }));
  };

  const handleQuickAddCustom = (e?: FormEvent) => {
    e?.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    if (existingNameMap.has(trimmed.toLowerCase())) {
      setSearchQuery('');
      return;
    }

    const targetCat: PackingCategoryId = activeCategory === 'all' ? 'personal' : activeCategory;
    const newItem: PackingItem = {
      id: `pack-${Date.now().toString(36)}`,
      name: trimmed,
      category: targetCat,
      quantity: 1,
      checked: false,
      assigneeName: '',
      isSuggested: false,
    };
    onUpdatePlanner((prev) => ({
      ...prev,
      packingList: [newItem, ...prev.packingList],
    }));
    setSearchQuery('');
  };

  const handleToggleChecked = (itemId: string) => {
    onUpdatePlanner((prev) => ({
      ...prev,
      packingList: prev.packingList.map((i) =>
        i.id === itemId ? { ...i, checked: !i.checked } : i
      ),
    }));
  };

  const handleAdjustQty = (itemId: string, delta: number) => {
    onUpdatePlanner((prev) => ({
      ...prev,
      packingList: prev.packingList.map((i) =>
        i.id === itemId ? { ...i, quantity: Math.max(1, Math.min(99, i.quantity + delta)) } : i
      ),
    }));
  };

  const handleAssignMember = (itemId: string, assigneeName: string) => {
    onUpdatePlanner((prev) => ({
      ...prev,
      packingList: prev.packingList.map((i) =>
        i.id === itemId ? { ...i, assigneeName } : i
      ),
    }));
  };

  const handleDeleteItem = (itemId: string) => {
    onUpdatePlanner((prev) => ({
      ...prev,
      packingList: prev.packingList.filter((i) => i.id !== itemId),
    }));
  };

  const handleRestoreDefaults = () => {
    const suggested = generateSuggestedPackingList(
      planner.area,
      planner.numDays,
      room.activities || [room.activity]
    );
    onUpdatePlanner((prev) => {
      const existingNames = new Set(prev.packingList.map((i) => i.name.trim().toLowerCase()));
      const additions = suggested.filter(
        (s) => !existingNames.has(s.name.trim().toLowerCase())
      );
      if (additions.length === 0) return prev;
      return {
        ...prev,
        packingList: [...prev.packingList, ...additions],
      };
    });
  };

  const getCategoryLabel = (catId: PackingCategoryId) =>
    PACKING_CATEGORIES.find((c) => c.id === catId)?.shortLabel || catId;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      {/* Top Packing Summary & Progress Strip */}
      <div className="p-5 sm:p-6 border-b border-slate-100 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src={BRAND_ASSETS.backpackCamp}
              alt="Hành trang chuyến đi"
              referrerPolicy="no-referrer"
              className="w-12 h-12 object-contain shrink-0"
            />
            <div className="min-w-0">
              <h3 className="text-lg font-extrabold text-slate-900 font-display">
                Chuẩn bị hành trang
              </h3>
              <p className="text-xs text-slate-500">
                Chọn nhanh đồ cần mang và đánh dấu khi đã xếp xong
              </p>
            </div>
          </div>

          <div className="text-right shrink-0">
            <p className="text-lg sm:text-xl font-mono font-extrabold text-slate-900 tabular-nums">
              {checkedCount}/{totalCount}
            </p>
            <p className="text-xs font-medium text-emerald-700 tabular-nums">{pct}% sẵn sàng</p>
          </div>
        </div>

        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full bg-emerald-600 rounded-full transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* Unified Instant Search + Quick Custom Add */}
        <form onSubmit={handleQuickAddCustom} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm nhanh hoặc nhập tên vật dụng mới (Enter để thêm)..."
              className="w-full min-h-[44px] pl-10 pr-9 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Xóa từ khóa"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {searchQuery.trim() && !exactMatchExists && (
            <button
              type="submit"
              className="min-h-[44px] px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm “{searchQuery.trim()}”</span>
            </button>
          )}
        </form>

        {/* Category Filter Tabs */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
          role="tablist"
          aria-label="Lọc theo nhóm vật dụng"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === 'all'}
            onClick={() => setActiveCategory('all')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeCategory === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
            }`}
          >
            Tất cả ({totalCount})
          </button>

          {PACKING_CATEGORIES.map((cat) => {
            const count = planner.packingList.filter((i) => i.category === cat.id).length;
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveCategory(cat.id)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                }`}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Fast 1-Tap Visual Item Picker Shelf */}
      <div className="px-5 sm:px-6 py-4 bg-slate-50/70 border-b border-slate-100 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowQuickPick((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 hover:text-slate-950"
          >
            <span>Chọn nhanh từ gợi ý</span>
            {showQuickPick ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>

          <button
            type="button"
            onClick={handleRestoreDefaults}
            className="text-xs font-semibold text-slate-500 hover:text-orange-700 inline-flex items-center gap-1 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Gợi ý theo chuyến đi</span>
          </button>
        </div>

        {showQuickPick && (
          <div className="flex flex-wrap gap-2">
            {quickPickOptions.length === 0 ? (
              <p className="text-xs text-slate-500 py-1">
                Không có gợi ý trùng khớp — nhấn Enter ở ô tìm kiếm để thêm trực tiếp.
              </p>
            ) : (
              quickPickOptions.map((opt) => {
                const isSelected = existingNameMap.has(opt.name.trim().toLowerCase());
                return (
                  <button
                    key={`${opt.category}-${opt.name}`}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleToggleQuickOption(opt)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-[0.98] whitespace-nowrap ${
                      isSelected
                        ? 'bg-emerald-700 border-emerald-700 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-orange-400 hover:text-orange-700'
                    }`}
                  >
                    {isSelected ? (
                      <Check className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Plus className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    )}
                    <span>{opt.name}</span>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Active Checklist Section */}
      <div className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-slate-900">
            Danh sách mang theo ({filteredChecklist.length})
          </h4>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            {(
              [
                { id: 'all', label: 'Tất cả' },
                { id: 'missing', label: `Chưa xong (${totalCount - checkedCount})` },
                { id: 'checked', label: `Đã xong (${checkedCount})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                  statusFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {filteredChecklist.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-700">
              {statusFilter === 'missing'
                ? 'Đã chuẩn bị xong toàn bộ vật dụng trong mục này.'
                : 'Chưa có vật dụng nào trong danh sách.'}
            </p>
            <p className="text-xs text-slate-500">
              Chạm vào các gợi ý phía trên hoặc nhập tên đồ dùng để thêm nhanh.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredChecklist.map((item) => (
              <div
                key={item.id}
                className="py-3 first:pt-1 last:pb-1 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => handleToggleChecked(item.id)}
                  className="flex items-center gap-3 text-left min-w-0 flex-1 group min-h-[36px]"
                >
                  <span
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                      item.checked
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'bg-white border-slate-300 group-hover:border-orange-500'
                    }`}
                  >
                    {item.checked && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`text-sm truncate ${
                        item.checked
                          ? 'line-through text-slate-400'
                          : 'text-slate-900 font-semibold'
                      }`}
                    >
                      {item.name}
                    </p>
                    {activeCategory === 'all' && (
                      <p className="text-[11px] text-slate-400">
                        {getCategoryLabel(item.category)}
                      </p>
                    )}
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0 ml-8 sm:ml-0">
                  <select
                    aria-label={`Phân công mang ${item.name}`}
                    value={item.assigneeName}
                    onChange={(e) => handleAssignMember(item.id, e.target.value)}
                    className="min-h-[34px] max-w-[112px] px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
                  >
                    <option value="">Tự mang</option>
                    {room.members.map((m) => (
                      <option key={m.id} value={m.nickname}>
                        {m.nickname}
                      </option>
                    ))}
                  </select>

                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
                    <button
                      type="button"
                      onClick={() => handleAdjustQty(item.id, -1)}
                      aria-label="Giảm số lượng"
                      className="w-8 h-8 inline-flex items-center justify-center text-slate-500 hover:text-slate-900"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center text-xs font-mono font-semibold tabular-nums text-slate-800">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAdjustQty(item.id, 1)}
                      aria-label="Tăng số lượng"
                      className="w-8 h-8 inline-flex items-center justify-center text-slate-500 hover:text-slate-900"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {(canEditStructure || !item.isSuggested) && (
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item.id)}
                      aria-label={`Xóa ${item.name}`}
                      className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
