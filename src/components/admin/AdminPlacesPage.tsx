import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import { formatVndPriceRange } from '../../lib/mediaValidation';
import { navigateTo } from '../../lib/navigation';
import { isSafeHttpUrl } from '../../lib/supabase';
import {
  deleteAdminPlace,
  fetchAdminPlaces,
  updatePlaceStatus,
} from '../../services/adminPlacesService';
import { fetchAreas, fetchCategories } from '../../services/adminTaxonomyService';
import {
  AdminPlaceWithRelations,
  AreaRow,
  CategoryRow,
  PUBLISH_STATUS_LABELS,
  PublishStatus,
} from '../../types/admin';

type StatusFilter = 'all' | PublishStatus;

const PAGE_SIZE = 10;

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function statusTextColor(status: PublishStatus): string {
  if (status === 'published') return 'text-emerald-700';
  if (status === 'draft') return 'text-amber-700';
  return 'text-slate-500';
}

export function AdminPlacesPage() {
  const { canEdit, session } = useAdminAuth();
  const [places, setPlaces] = useState<AdminPlaceWithRelations[]>([]);
  const [areas, setAreas] = useState<AreaRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // Filters & Pagination
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [areaFilter, setAreaFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [page, setPage] = useState(1);

  // Row Actions
  const [busyId, setBusyId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [deleteTarget, setDeleteTarget] = useState<AdminPlaceWithRelations | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [placesData, areasData, categoriesData] = await Promise.all([
        fetchAdminPlaces(),
        fetchAreas(),
        fetchCategories(),
      ]);
      setPlaces(placesData);
      setAreas(areasData);
      setCategories(categoriesData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách địa điểm.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, areaFilter, categoryFilter]);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => map.set(c.id, c.name));
    return map;
  }, [categories]);

  const statusCounts = useMemo(() => {
    let published = 0;
    let draft = 0;
    let archived = 0;
    for (const p of places) {
      if (p.status === 'published') published++;
      else if (p.status === 'draft') draft++;
      else archived++;
    }
    return { all: places.length, published, draft, archived };
  }, [places]);

  // Coverage Matrix (Area x Tier-1 Parent Category) for published places
  const parentCategories = useMemo(() => {
    const tier1 = categories.filter((c) => !c.parent_id && c.is_active);
    return tier1.length > 0 ? tier1 : categories.filter((c) => c.is_active).slice(0, 5);
  }, [categories]);

  const activeAreas = useMemo(() => areas.filter((a) => a.is_active), [areas]);

  const coverageMatrix = useMemo(() => {
    const childToParent = new Map<string, string>();
    for (const cat of categories) {
      if (cat.parent_id) childToParent.set(cat.id, cat.parent_id);
    }
    const counts = new Map<string, number>();
    for (const place of places) {
      if (place.status !== 'published' || !place.area_id) continue;
      const parentIds = new Set<string>();
      for (const cid of place.category_ids) {
        parentIds.add(childToParent.get(cid) ?? cid);
      }
      for (const pid of parentIds) {
        const key = `${place.area_id}__${pid}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    return counts;
  }, [places, categories]);

  const filteredPlaces = useMemo(() => {
    const query = search.trim().toLowerCase();
    return places.filter((place) => {
      if (statusFilter !== 'all' && place.status !== statusFilter) return false;
      if (areaFilter !== 'all' && place.area_id !== areaFilter) return false;
      if (categoryFilter !== 'all' && !place.category_ids.includes(categoryFilter)) return false;
      if (!query) return true;
      return (
        place.name.toLowerCase().includes(query) ||
        place.slug.toLowerCase().includes(query) ||
        place.address.toLowerCase().includes(query) ||
        place.area_name.toLowerCase().includes(query)
      );
    });
  }, [places, search, statusFilter, areaFilter, categoryFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredPlaces.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedPlaces = filteredPlaces.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const handleStatusChange = async (place: AdminPlaceWithRelations, nextStatus: PublishStatus) => {
    if (!canEdit || busyId || place.status === nextStatus) return;
    setBusyId(place.id);
    setFeedback(null);
    try {
      const updated = await updatePlaceStatus(place.id, nextStatus, session?.user?.id ?? null);
      setPlaces((prev) =>
        prev.map((row) =>
          row.id === place.id
            ? { ...row, status: updated.status, updated_at: updated.updated_at }
            : row
        )
      );
      setFeedback({
        type: 'success',
        message: `Đã chuyển "${place.name}" sang trạng thái ${PUBLISH_STATUS_LABELS[nextStatus]}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể đổi trạng thái xuất bản.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!canEdit || !deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await deleteAdminPlace(deleteTarget.id);
      setPlaces((prev) => prev.filter((row) => row.id !== deleteTarget.id));
      setFeedback({
        type: 'success',
        message: `Đã xóa địa điểm "${deleteTarget.name}" cùng hình ảnh và video liên quan.`,
      });
      setDeleteTarget(null);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể xóa địa điểm này.',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Đóng thông báo"
            className="p-1 rounded-lg hover:bg-black/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Coverage Matrix (Area x Parent Category) */}
      {!loading && activeAreas.length > 0 && parentCategories.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                Ma trận độ phủ địa điểm đang xuất bản (Khu vực × Danh mục chính)
              </h2>
              <p className="text-[11px] text-slate-500">
                Ô màu vàng có dưới 3 quán (cần nhập bổ sung). Nhấp vào ô để lọc nhanh bảng bên dưới.
              </p>
            </div>
            {(areaFilter !== 'all' || categoryFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setAreaFilter('all');
                  setCategoryFilter('all');
                }}
                className="text-xs font-semibold text-orange-600 hover:text-orange-700 underline underline-offset-2"
              >
                Xóa bộ lọc ma trận
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-1.5 pr-3 text-left font-semibold">Khu vực</th>
                  {parentCategories.map((cat) => (
                    <th key={cat.id} className="py-1.5 px-2 text-center font-semibold whitespace-nowrap">
                      {cat.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeAreas.map((area) => (
                  <tr key={area.id}>
                    <td className="py-1.5 pr-3 font-medium text-slate-800 whitespace-nowrap">
                      {area.name}
                    </td>
                    {parentCategories.map((cat) => {
                      const count = coverageMatrix.get(`${area.id}__${cat.id}`) ?? 0;
                      const isSelected = areaFilter === area.id && categoryFilter === cat.id;
                      const isLow = count < 3;
                      return (
                        <td key={cat.id} className="py-1.5 px-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setStatusFilter('published');
                              setAreaFilter(isSelected ? 'all' : area.id);
                              setCategoryFilter(isSelected ? 'all' : cat.id);
                            }}
                            className={`min-w-[44px] h-7 px-2 rounded-lg font-mono font-semibold tabular-nums transition-colors border ${
                              isSelected
                                ? 'border-orange-600 bg-orange-600 text-white'
                                : isLow
                                  ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                  : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            }`}
                            title={`${area.name} × ${cat.name}: ${count} quán đang xuất bản`}
                          >
                            {count}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Top Status Tabs + Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Lọc theo trạng thái xuất bản"
          className="inline-flex bg-slate-200/70 p-1 rounded-xl self-start overflow-x-auto max-w-full"
        >
          {(
            [
              { id: 'all', label: 'Tất cả', count: statusCounts.all },
              { id: 'published', label: 'Đã xuất bản', count: statusCounts.published },
              { id: 'draft', label: 'Nháp', count: statusCounts.draft },
              { id: 'archived', label: 'Lưu trữ', count: statusCounts.archived },
            ] as { id: StatusFilter; label: string; count: number }[]
          ).map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.id)}
                className={`h-9 px-3.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-xs text-slate-400 tabular-nums">{tab.count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Tải lại</span>
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={() => navigateTo('/admin/places/new')}
              className="h-10 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm địa điểm</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Single-Elevation Table Container */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Search & Taxonomy Filters */}
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên địa điểm, địa chỉ, khu vực..."
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-orange-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Lọc theo khu vực"
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
              className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-700 focus:outline-none focus:border-orange-500"
            >
              <option value="all">Tất cả khu vực</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc theo danh mục"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-700 focus:outline-none focus:border-orange-500"
            >
              <option value="all">Tất cả danh mục</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            {(search || areaFilter !== 'all' || categoryFilter !== 'all' || statusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setAreaFilter('all');
                  setCategoryFilter('all');
                  setStatusFilter('all');
                }}
                className="h-10 px-3 rounded-xl text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                Xóa bộ lọc
              </button>
            )}
          </div>
        </div>

        {/* Table Content */}
        {error ? (
          <div className="p-8 text-center space-y-3">
            <AlertCircle className="w-6 h-6 text-red-500 mx-auto" />
            <p className="text-sm font-medium text-slate-900">{error}</p>
            <button
              type="button"
              onClick={() => void loadData()}
              className="h-9 px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold"
            >
              Thử lại
            </button>
          </div>
        ) : loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="h-14 rounded-lg bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : paginatedPlaces.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
              <MapPin className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">
                {places.length === 0 ? 'Chưa có địa điểm nào trong hệ thống' : 'Không tìm thấy địa điểm phù hợp'}
              </p>
              <p className="text-xs text-slate-500">
                {places.length === 0
                  ? 'Bắt đầu thêm địa điểm, tải hình ảnh và xuất bản để đồng bộ sang hệ thống quẹt Tinder.'
                  : 'Thử thay đổi từ khóa hoặc xóa bộ lọc khu vực / danh mục.'}
              </p>
            </div>
            {places.length === 0 && canEdit && (
              <button
                type="button"
                onClick={() => navigateTo('/admin/places/new')}
                className="h-10 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm địa điểm đầu tiên</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-4">Địa điểm</th>
                  <th className="py-3 px-4 hidden md:table-cell">Khu vực &amp; Danh mục</th>
                  <th className="py-3 px-4 hidden lg:table-cell">Khoảng giá</th>
                  <th className="py-3 px-4 w-24 hidden sm:table-cell text-right">Media</th>
                  <th className="py-3 px-4 w-36">Trạng thái</th>
                  <th className="py-3 px-4 w-28 hidden xl:table-cell">Cập nhật</th>
                  <th className="py-3 px-4 w-28 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginatedPlaces.map((place) => {
                  const isBusy = busyId === place.id;
                  const catNames = place.category_ids
                    .map((cid) => categoryNameMap.get(cid))
                    .filter(Boolean)
                    .join(' · ');
                  const hasValidThumb =
                    Boolean(place.thumbnail_url) &&
                    isSafeHttpUrl(place.thumbnail_url) &&
                    !brokenImages[place.id];

                  return (
                    <tr key={place.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4 align-middle">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                            {hasValidThumb ? (
                              <img
                                src={place.thumbnail_url}
                                alt={place.name}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setBrokenImages((prev) => ({ ...prev, [place.id]: true }))
                                }
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <ImageIcon className="w-4 h-4 text-slate-400" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => navigateTo(`/admin/places/${encodeURIComponent(place.id)}`)}
                              className="font-semibold text-slate-900 hover:text-orange-700 transition-colors text-left truncate block max-w-[240px] sm:max-w-xs"
                            >
                              {place.name}
                            </button>
                            <p className="text-xs text-slate-500 truncate max-w-[240px] sm:max-w-xs mt-0.5">
                              {place.address || place.slug}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 align-middle hidden md:table-cell">
                        <p className="text-xs font-medium text-slate-800">
                          {place.area_name || <span className="text-slate-400">Chưa gán khu vực</span>}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 truncate max-w-[220px]">
                          {catNames || 'Chưa chọn danh mục'}
                        </p>
                      </td>

                      <td className="py-3 px-4 align-middle hidden lg:table-cell font-mono tabular-nums text-xs text-slate-700">
                        {formatVndPriceRange(place.min_price, place.max_price, place.price_unit)}
                      </td>

                      <td className="py-3 px-4 align-middle hidden sm:table-cell text-right font-mono tabular-nums text-xs text-slate-600">
                        <span>{place.images_count} ảnh</span>
                        <span className="text-slate-300 mx-1">·</span>
                        <span>{place.videos_count} vid</span>
                      </td>

                      <td className="py-3 px-4 align-middle">
                        {canEdit ? (
                          <div className="relative inline-flex items-center">
                            <select
                              aria-label={`Trạng thái của ${place.name}`}
                              value={place.status}
                              disabled={isBusy}
                              onChange={(e) =>
                                void handleStatusChange(place, e.target.value as PublishStatus)
                              }
                              className={`h-8 pl-2.5 pr-6 rounded-lg border border-slate-200 bg-white text-xs font-semibold focus:outline-none focus:border-orange-500 disabled:opacity-50 ${statusTextColor(
                                place.status
                              )}`}
                            >
                              <option value="draft">Nháp</option>
                              <option value="published">Đã xuất bản</option>
                              <option value="archived">Lưu trữ</option>
                            </select>
                            {isBusy && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400 ml-1.5" />
                            )}
                          </div>
                        ) : (
                          <span className={`text-xs font-semibold ${statusTextColor(place.status)}`}>
                            {PUBLISH_STATUS_LABELS[place.status]}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 align-middle hidden xl:table-cell font-mono tabular-nums text-xs text-slate-500">
                        {formatShortDate(place.updated_at)}
                      </td>

                      <td className="py-3 px-4 align-middle text-right">
                        <div className="inline-flex items-center gap-1">
                          {place.google_maps_url && isSafeHttpUrl(place.google_maps_url) && (
                            <a
                              href={place.google_maps_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Mở Google Maps của ${place.name}`}
                              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          )}

                          <button
                            type="button"
                            onClick={() => navigateTo(`/admin/places/${encodeURIComponent(place.id)}`)}
                            aria-label={canEdit ? `Chỉnh sửa ${place.name}` : `Xem ${place.name}`}
                            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-600 hover:text-orange-700 hover:bg-orange-50 transition-colors"
                          >
                            {canEdit ? <Pencil className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>

                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(place)}
                              aria-label={`Xóa ${place.name}`}
                              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!loading && !error && filteredPlaces.length > 0 && (
          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              Hiển thị {(currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, filteredPlaces.length)} / {filteredPlaces.length}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Trước</span>
              </button>
              <span className="px-2 font-mono tabular-nums font-medium text-slate-800">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1"
              >
                <span>Sau</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl p-6 space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900">Xác nhận xóa địa điểm</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Bạn có chắc muốn xóa địa điểm{' '}
              <span className="font-semibold text-slate-900">"{deleteTarget.name}"</span>? Toàn bộ
              hình ảnh ({deleteTarget.images_count}) và video review ({deleteTarget.videos_count})
              thuộc địa điểm này cũng sẽ bị xóa khỏi Supabase.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="h-10 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete()}
                disabled={deleting}
                className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
              >
                {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Xóa địa điểm</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
