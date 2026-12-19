import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import { slugifyVietnamese } from '../../lib/supabase';
import {
  createArea,
  createCategory,
  createTag,
  deleteArea,
  deleteCategory,
  deleteTag,
  fetchAreas,
  fetchCategories,
  fetchTags,
  isCategoryMigration003Missing,
  updateArea,
  updateCategory,
  updateTag,
} from '../../services/adminTaxonomyService';
import { AreaRow, CategoryRow, TagRow } from '../../types/admin';
import { AdminTaxonomyMigrationBanner } from './AdminTaxonomyMigrationBanner';

type TaxonomyTab = 'areas' | 'categories' | 'tags';
type ActiveFilter = 'all' | 'active' | 'inactive';

const PAGE_SIZE = 10;

interface FormState {
  id: string | null;
  name: string;
  slug: string;
  slugTouched: boolean;
  description: string;
  display_order: number;
  is_active: boolean;
  parent_id: string;
  synonymsText: string;
  tag_group: 'group_size' | 'budget' | 'utility';
}

const EMPTY_FORM: FormState = {
  id: null,
  name: '',
  slug: '',
  slugTouched: false,
  description: '',
  display_order: 0,
  is_active: true,
  parent_id: '',
  synonymsText: '',
  tag_group: 'utility',
};

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function AdminCategoriesPage() {
  const { canEdit } = useAdminAuth();
  const [activeTab, setActiveTab] = useState<TaxonomyTab>('areas');
  const [areas, setAreas] = useState<AreaRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [tags, setTags] = useState<TagRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // Filters & Pagination
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>('all');
  const [page, setPage] = useState(1);

  // Modals & Busy state
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    tab: TaxonomyTab;
    id: string;
    name: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [areasData, categoriesData, tagsData] = await Promise.all([
        fetchAreas(),
        fetchCategories(),
        fetchTags(),
      ]);
      setAreas(areasData);
      setCategories(categoriesData);
      setTags(tagsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh mục và khu vực.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    setPage(1);
    setSearch('');
    setActiveFilter('all');
  }, [activeTab]);

  useEffect(() => {
    setPage(1);
  }, [search, activeFilter]);

  const showFeedback = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
  };

  const tabMeta = {
    areas: { singular: 'khu vực', plural: 'Khu vực', count: areas.length },
    categories: { singular: 'danh mục', plural: 'Danh mục hoạt động', count: categories.length },
    tags: { singular: 'tag', plural: 'Tags', count: tags.length },
  };

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (activeTab === 'areas') {
      return areas.filter((item) => {
        if (activeFilter === 'active' && !item.is_active) return false;
        if (activeFilter === 'inactive' && item.is_active) return false;
        if (!query) return true;
        return (
          item.name.toLowerCase().includes(query) ||
          item.slug.toLowerCase().includes(query) ||
          item.description.toLowerCase().includes(query)
        );
      });
    }

    if (activeTab === 'categories') {
      return categories.filter((item) => {
        if (activeFilter === 'active' && !item.is_active) return false;
        if (activeFilter === 'inactive' && item.is_active) return false;
        if (!query) return true;
        return (
          item.name.toLowerCase().includes(query) ||
          item.slug.toLowerCase().includes(query) ||
          item.description.toLowerCase().includes(query)
        );
      });
    }

    return tags.filter((item) => {
      if (!query) return true;
      return item.name.toLowerCase().includes(query) || item.slug.toLowerCase().includes(query);
    });
  }, [activeTab, areas, categories, tags, search, activeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedItems = filteredItems.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const openCreateModal = () => {
    if (!canEdit) return;
    const nextOrder =
      activeTab === 'areas'
        ? areas.reduce((max, item) => Math.max(max, item.display_order), 0) + 1
        : activeTab === 'categories'
          ? categories.reduce((max, item) => Math.max(max, item.display_order), 0) + 1
          : 0;

    setForm({
      ...EMPTY_FORM,
      display_order: nextOrder,
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (item: AreaRow | CategoryRow | TagRow) => {
    if (!canEdit) return;
    const isRich = 'display_order' in item;
    const catItem = 'parent_id' in item ? (item as CategoryRow) : null;
    const tagItem = 'tag_group' in item ? (item as TagRow) : null;
    setForm({
      id: item.id,
      name: item.name,
      slug: item.slug,
      slugTouched: true,
      description: isRich ? item.description : '',
      display_order: isRich ? item.display_order : 0,
      is_active: isRich ? item.is_active : true,
      parent_id: catItem?.parent_id ?? '',
      synonymsText: Array.isArray(catItem?.synonyms) ? catItem.synonyms.join(', ') : '',
      tag_group: tagItem?.tag_group ?? 'utility',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleNameChange = (value: string) => {
    setForm((prev) => ({
      ...prev,
      name: value,
      slug: prev.slugTouched ? prev.slug : slugifyVietnamese(value),
    }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;

    const cleanName = form.name.trim();
    const cleanSlug = slugifyVietnamese(form.slug.trim() || cleanName);
    if (!cleanName) {
      setFormError(`Vui lòng nhập tên ${tabMeta[activeTab].singular}.`);
      return;
    }
    if (!cleanSlug) {
      setFormError('Slug không hợp lệ. Vui lòng nhập chữ cái hoặc số.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      if (activeTab === 'areas') {
        if (form.id) {
          const updated = await updateArea(form.id, {
            name: cleanName,
            slug: cleanSlug,
            description: form.description,
            display_order: form.display_order,
            is_active: form.is_active,
          });
          setAreas((prev) =>
            prev
              .map((row) => (row.id === updated.id ? updated : row))
              .sort((a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name))
          );
          showFeedback('success', `Đã cập nhật khu vực "${updated.name}".`);
        } else {
          const created = await createArea({
            name: cleanName,
            slug: cleanSlug,
            description: form.description,
            display_order: form.display_order,
            is_active: form.is_active,
          });
          setAreas((prev) =>
            [...prev, created].sort(
              (a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name)
            )
          );
          showFeedback('success', `Đã thêm khu vực "${created.name}".`);
        }
      } else if (activeTab === 'categories') {
        const parsedSynonyms = form.synonymsText
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        const parentId = form.parent_id && form.parent_id !== form.id ? form.parent_id : null;
        if (form.id) {
          const updated = await updateCategory(form.id, {
            name: cleanName,
            slug: cleanSlug,
            description: form.description,
            display_order: form.display_order,
            is_active: form.is_active,
            parent_id: parentId,
            synonyms: parsedSynonyms,
          });
          setCategories((prev) =>
            prev
              .map((row) => (row.id === updated.id ? updated : row))
              .sort((a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name))
          );
          showFeedback('success', `Đã cập nhật danh mục "${updated.name}".`);
        } else {
          const created = await createCategory({
            name: cleanName,
            slug: cleanSlug,
            description: form.description,
            display_order: form.display_order,
            is_active: form.is_active,
            parent_id: parentId,
            synonyms: parsedSynonyms,
          });
          setCategories((prev) =>
            [...prev, created].sort(
              (a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name)
            )
          );
          showFeedback('success', `Đã thêm danh mục "${created.name}".`);
        }
      } else {
        if (form.id) {
          const updated = await updateTag(form.id, {
            name: cleanName,
            slug: cleanSlug,
            tag_group: form.tag_group,
          });
          setTags((prev) =>
            prev
              .map((row) => (row.id === updated.id ? updated : row))
              .sort((a, b) => a.name.localeCompare(b.name))
          );
          showFeedback('success', `Đã cập nhật tag "${updated.name}".`);
        } else {
          const created = await createTag({
            name: cleanName,
            slug: cleanSlug,
            tag_group: form.tag_group,
          });
          setTags((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
          showFeedback('success', `Đã thêm tag "${created.name}".`);
        }
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu thay đổi.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: AreaRow | CategoryRow) => {
    if (!canEdit || busyRowId) return;
    setBusyRowId(item.id);
    setFeedback(null);
    try {
      if (activeTab === 'areas') {
        const updated = await updateArea(item.id, { is_active: !item.is_active });
        setAreas((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
        showFeedback(
          'success',
          `${updated.is_active ? 'Đã bật' : 'Đã tắt'} khu vực "${updated.name}".`
        );
      } else if (activeTab === 'categories') {
        const updated = await updateCategory(item.id, { is_active: !item.is_active });
        setCategories((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
        showFeedback(
          'success',
          `${updated.is_active ? 'Đã bật' : 'Đã tắt'} danh mục "${updated.name}".`
        );
      }
    } catch (err) {
      showFeedback('error', err instanceof Error ? err.message : 'Không thể đổi trạng thái.');
    } finally {
      setBusyRowId(null);
    }
  };

  const handleReorder = async (item: AreaRow | CategoryRow, direction: 'up' | 'down') => {
    if (!canEdit || busyRowId) return;
    const list = activeTab === 'areas' ? areas : categories;
    const index = list.findIndex((row) => row.id === item.id);
    const swapIndex = direction === 'up' ? index - 1 : index + 1;
    if (index < 0 || swapIndex < 0 || swapIndex >= list.length) return;

    const neighbor = list[swapIndex];
    const nextItemOrder =
      neighbor.display_order === item.display_order
        ? direction === 'up'
          ? item.display_order - 1
          : item.display_order + 1
        : neighbor.display_order;
    const nextNeighborOrder = item.display_order;

    setBusyRowId(item.id);
    setFeedback(null);
    try {
      if (activeTab === 'areas') {
        const [u1, u2] = await Promise.all([
          updateArea(item.id, { display_order: nextItemOrder }),
          updateArea(neighbor.id, { display_order: nextNeighborOrder }),
        ]);
        setAreas((prev) =>
          prev
            .map((row) => (row.id === u1.id ? u1 : row.id === u2.id ? u2 : row))
            .sort((a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name))
        );
      } else {
        const [u1, u2] = await Promise.all([
          updateCategory(item.id, { display_order: nextItemOrder }),
          updateCategory(neighbor.id, { display_order: nextNeighborOrder }),
        ]);
        setCategories((prev) =>
          prev
            .map((row) => (row.id === u1.id ? u1 : row.id === u2.id ? u2 : row))
            .sort((a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name))
        );
      }
    } catch (err) {
      showFeedback('error', err instanceof Error ? err.message : 'Không thể đổi thứ tự hiển thị.');
    } finally {
      setBusyRowId(null);
    }
  };

  const confirmDelete = async () => {
    if (!canEdit || !deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      if (deleteTarget.tab === 'areas') {
        await deleteArea(deleteTarget.id);
        setAreas((prev) => prev.filter((row) => row.id !== deleteTarget.id));
      } else if (deleteTarget.tab === 'categories') {
        await deleteCategory(deleteTarget.id);
        setCategories((prev) => prev.filter((row) => row.id !== deleteTarget.id));
      } else {
        await deleteTag(deleteTarget.id);
        setTags((prev) => prev.filter((row) => row.id !== deleteTarget.id));
      }
      showFeedback('success', `Đã xóa "${deleteTarget.name}".`);
      setDeleteTarget(null);
    } catch (err) {
      showFeedback('error', err instanceof Error ? err.message : 'Không thể xóa mục này.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const hasOrderAndStatus = activeTab === 'areas' || activeTab === 'categories';
  const fullListForReorder = activeTab === 'areas' ? areas : categories;

  return (
    <div className="space-y-5">
      {/* Feedback banner */}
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

      {/* Segmented Tabs + Create button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Phân loại danh mục"
          className="inline-flex bg-slate-200/70 p-1 rounded-xl self-start overflow-x-auto max-w-full"
        >
          {(['areas', 'categories', 'tags'] as TaxonomyTab[]).map((tab) => {
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab)}
                className={`h-9 px-3.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{tabMeta[tab].plural}</span>
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {tabMeta[tab].count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Tải lại</span>
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={openCreateModal}
              className="h-10 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm {tabMeta[activeTab].singular}</span>
            </button>
          )}
        </div>
      </div>

      {activeTab === 'categories' &&
        (isCategoryMigration003Missing() ||
          (categories.length > 0 && categories.every((c) => !c.parent_id))) && (
          <AdminTaxonomyMigrationBanner
            schemaMissing={isCategoryMigration003Missing()}
            onReload={() => void loadAll()}
          />
        )}

      {/* Main Single-Elevation Table Container */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Tìm theo tên hoặc slug ${tabMeta[activeTab].singular}...`}
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-orange-500"
            />
          </div>

          {hasOrderAndStatus && (
            <div className="inline-flex bg-slate-100 p-1 rounded-xl self-start sm:self-auto">
              {(
                [
                  { id: 'all', label: 'Tất cả' },
                  { id: 'active', label: 'Đang bật' },
                  { id: 'inactive', label: 'Đang tắt' },
                ] as { id: ActiveFilter; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setActiveFilter(opt.id)}
                  className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    activeFilter === opt.id
                      ? 'bg-white text-slate-900 shadow-2xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Error state */}
        {error ? (
          <div className="p-8 text-center space-y-3">
            <AlertCircle className="w-6 h-6 text-red-500 mx-auto" />
            <p className="text-sm font-medium text-slate-900">{error}</p>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="h-9 px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
            >
              Thử tải lại
            </button>
          </div>
        ) : loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-11 rounded-lg bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : paginatedItems.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-900">
              Không tìm thấy {tabMeta[activeTab].singular} nào
            </p>
            <p className="text-xs text-slate-500">
              {search || activeFilter !== 'all'
                ? 'Hãy thử xóa từ khóa tìm kiếm hoặc đổi bộ lọc trạng thái.'
                : `Chưa có dữ liệu ${tabMeta[activeTab].singular} trong Supabase.`}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  {hasOrderAndStatus && <th className="py-3 px-4 w-24">Thứ tự</th>}
                  <th className="py-3 px-4">Tên &amp; Slug</th>
                  {hasOrderAndStatus && <th className="py-3 px-4 hidden md:table-cell">Mô tả</th>}
                  {hasOrderAndStatus && <th className="py-3 px-4 w-32">Trạng thái</th>}
                  <th className="py-3 px-4 w-32 hidden sm:table-cell">Ngày tạo</th>
                  {canEdit && <th className="py-3 px-4 w-28 text-right">Thao tác</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginatedItems.map((item) => {
                  const richItem: AreaRow | CategoryRow | null =
                    'display_order' in item ? (item as AreaRow | CategoryRow) : null;
                  const fullIdx = richItem
                    ? fullListForReorder.findIndex((row) => row.id === richItem.id)
                    : -1;
                  const isBusy = busyRowId === item.id;

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                      {hasOrderAndStatus && richItem && (
                        <td className="py-3 px-4 align-middle">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono tabular-nums text-xs font-semibold text-slate-700 w-6">
                              {richItem.display_order}
                            </span>
                            {canEdit && (
                              <div className="flex items-center">
                                <button
                                  type="button"
                                  disabled={isBusy || fullIdx <= 0}
                                  onClick={() => void handleReorder(richItem, 'up')}
                                  aria-label={`Đưa ${richItem.name} lên`}
                                  className="h-7 w-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-30 disabled:pointer-events-none"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    isBusy ||
                                    fullIdx < 0 ||
                                    fullIdx >= fullListForReorder.length - 1
                                  }
                                  onClick={() => void handleReorder(richItem, 'down')}
                                  aria-label={`Đưa ${richItem.name} xuống`}
                                  className="h-7 w-7 inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-30 disabled:pointer-events-none"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </td>
                      )}

                      <td className="py-3 px-4 align-middle">
                        <p className="font-semibold text-slate-900">{item.name}</p>
                        <p className="font-mono text-xs text-slate-500 mt-0.5">{item.slug}</p>
                      </td>

                      {hasOrderAndStatus && richItem && (
                        <td className="py-3 px-4 align-middle hidden md:table-cell text-slate-600 max-w-xs">
                          <p className="truncate text-xs">
                            {richItem.description || <span className="text-slate-400">—</span>}
                          </p>
                        </td>
                      )}

                      {hasOrderAndStatus && richItem && (
                        <td className="py-3 px-4 align-middle">
                          {canEdit ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleToggleActive(richItem)}
                              className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                                richItem.is_active
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  : 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              {isBusy ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <span>{richItem.is_active ? 'Đang bật' : 'Đang tắt'}</span>
                              )}
                            </button>
                          ) : (
                            <span
                              className={`text-xs font-medium ${
                                richItem.is_active ? 'text-emerald-700' : 'text-slate-500'
                              }`}
                            >
                              {richItem.is_active ? 'Đang bật' : 'Đang tắt'}
                            </span>
                          )}
                        </td>
                      )}

                      <td className="py-3 px-4 align-middle hidden sm:table-cell font-mono tabular-nums text-xs text-slate-500">
                        {formatShortDate(item.created_at)}
                      </td>

                      {canEdit && (
                        <td className="py-3 px-4 align-middle text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              aria-label={`Sửa ${item.name}`}
                              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-600 hover:text-orange-700 hover:bg-orange-50 transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({ tab: activeTab, id: item.id, name: item.name })
                              }
                              aria-label={`Xóa ${item.name}`}
                              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination footer */}
        {!loading && !error && filteredItems.length > 0 && (
          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              Hiển thị {(currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, filteredItems.length)} / {filteredItems.length}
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

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="taxonomy-modal-title"
            className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 id="taxonomy-modal-title" className="text-base font-bold text-slate-900">
                {form.id ? 'Chỉnh sửa' : 'Thêm mới'} {tabMeta[activeTab].singular}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Đóng"
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="tax-name"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Tên {tabMeta[activeTab].singular} <span className="text-red-500">*</span>
                </label>
                <input
                  id="tax-name"
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder={
                    activeTab === 'areas'
                      ? 'VD: Gần KTX Khu A'
                      : activeTab === 'categories'
                        ? 'VD: Cà phê học bài'
                        : 'VD: View đẹp'
                  }
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15"
                />
              </div>

              <div>
                <label
                  htmlFor="tax-slug"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Slug (định danh URL) <span className="text-red-500">*</span>
                </label>
                <input
                  id="tax-slug"
                  type="text"
                  required
                  value={form.slug}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      slug: e.target.value,
                      slugTouched: true,
                    }))
                  }
                  placeholder="gan-ktx-khu-a"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 font-mono text-sm text-slate-900 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Tự sinh không dấu từ tên; chỉ dùng chữ thường, số và dấu gạch ngang.
                </p>
              </div>

              {activeTab === 'categories' && (
                <>
                  <div>
                    <label
                      htmlFor="tax-parent"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Danh mục cha (Tầng 1)
                    </label>
                    <select
                      id="tax-parent"
                      value={form.parent_id}
                      onChange={(e) => setForm((prev) => ({ ...prev, parent_id: e.target.value }))}
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-orange-500"
                    >
                      <option value="">— Là danh mục chính (Tầng 1) —</option>
                      {categories
                        .filter((c) => !c.parent_id && c.id !== form.id)
                        .map((parent) => (
                          <option key={parent.id} value={parent.id}>
                            Thuộc nhóm: {parent.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="tax-synonyms"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Từ khóa đồng nghĩa (nhận diện tự động từ tên kèo)
                    </label>
                    <input
                      id="tax-synonyms"
                      type="text"
                      value={form.synonymsText}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, synonymsText: e.target.value }))
                      }
                      placeholder="VD: lau, an lau, lau bo, tokbokki, hotpot"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500"
                    />
                    <p className="mt-1 text-xs text-slate-500">
                      Ngăn cách bằng dấu phẩy. Dùng để tự lọc đúng món khi User đặt tên kèo.
                    </p>
                  </div>
                </>
              )}

              {activeTab === 'tags' && (
                <div>
                  <label
                    htmlFor="tax-tag-group"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Nhóm Tag ngữ cảnh (Tầng 3)
                  </label>
                  <select
                    id="tax-tag-group"
                    value={form.tag_group}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        tag_group: e.target.value as 'group_size' | 'budget' | 'utility',
                      }))
                    }
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-orange-500"
                  >
                    <option value="group_size">Quy mô nhóm (Nhóm nhỏ / Nhóm đông / Phòng riêng)</option>
                    <option value="budget">Ngân sách (Dưới 50k / 50k–150k...)</option>
                    <option value="utility">Tiện ích (Giá SV / Mở khuya / Gửi xe...)</option>
                  </select>
                </div>
              )}

              {hasOrderAndStatus && (
                <>
                  <div>
                    <label
                      htmlFor="tax-desc"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Mô tả ngắn
                    </label>
                    <textarea
                      id="tax-desc"
                      rows={2}
                      value={form.description}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, description: e.target.value }))
                      }
                      placeholder="Ghi chú phạm vi khu vực hoặc nhóm hoạt động..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="tax-order"
                        className="block text-sm font-medium text-slate-700 mb-1.5"
                      >
                        Thứ tự hiển thị
                      </label>
                      <input
                        id="tax-order"
                        type="number"
                        value={form.display_order}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            display_order: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15"
                      />
                    </div>

                    <div className="flex flex-col justify-end">
                      <label className="flex items-center gap-2.5 h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={form.is_active}
                          onChange={(e) =>
                            setForm((prev) => ({ ...prev, is_active: e.target.checked }))
                          }
                          className="w-4 h-4 rounded accent-orange-600"
                        />
                        <span className="text-sm font-medium text-slate-800">
                          Đang kích hoạt
                        </span>
                      </label>
                    </div>
                  </div>
                </>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="h-10 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{form.id ? 'Lưu thay đổi' : 'Tạo mới'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl p-6 space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900">Xác nhận xóa</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Bạn có chắc muốn xóa{' '}
              <span className="font-semibold text-slate-900">"{deleteTarget.name}"</span>? Thao
              tác này không thể hoàn tác.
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
                <span>Xóa vĩnh viễn</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
