import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Film,
  Link2,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import {
  formatFileSize,
  getTikTokPlayerUrl,
  isSafeTikTokEmbedUrl,
  parseTikTokUrl,
  validateImageFile,
  validateVideoFile,
} from '../../lib/mediaValidation';
import { isSafeHttpUrl } from '../../lib/supabase';
import {
  deleteAdminVideo,
  fetchAdminVideos,
  fetchPlaceOptions,
  saveAdminVideo,
  updateVideoStatus,
} from '../../services/adminVideosService';
import {
  AdminPlaceOption,
  AdminVideoWithPlace,
  PUBLISH_STATUS_LABELS,
  PublishStatus,
  VIDEO_ASPECT_LABELS,
  VIDEO_SOURCE_LABELS,
  VideoAspectRatio,
  VideoSourceType,
} from '../../types/admin';

type StatusFilter = 'all' | PublishStatus;
type SourceFilter = 'all' | VideoSourceType;
type AspectFilter = 'all' | VideoAspectRatio;

const PAGE_SIZE = 10;

interface VideoFormState {
  id: string | null;
  place_id: string;
  title: string;
  source_type: VideoSourceType;
  tiktok_url: string;
  existing_source_url: string;
  existing_storage_path: string;
  video_file: File | null;
  thumbnail_url: string;
  thumbnail_file: File | null;
  aspect_ratio: VideoAspectRatio;
  description: string;
  display_order: number;
  status: PublishStatus;
}

const EMPTY_FORM: VideoFormState = {
  id: null,
  place_id: '',
  title: '',
  source_type: 'tiktok',
  tiktok_url: '',
  existing_source_url: '',
  existing_storage_path: '',
  video_file: null,
  thumbnail_url: '',
  thumbnail_file: null,
  aspect_ratio: 'portrait',
  description: '',
  display_order: 0,
  status: 'draft',
};

function statusTextColor(status: PublishStatus): string {
  if (status === 'published') return 'text-emerald-700';
  if (status === 'draft') return 'text-amber-700';
  return 'text-slate-500';
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function AdminVideosPage() {
  const { canEdit, session } = useAdminAuth();
  const [videos, setVideos] = useState<AdminVideoWithPlace[]>([]);
  const [places, setPlaces] = useState<AdminPlaceOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // Filters & pagination
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [placeFilter, setPlaceFilter] = useState<string>('all');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [aspectFilter, setAspectFilter] = useState<AspectFilter>('all');
  const [page, setPage] = useState(1);

  // Row / modal states
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<VideoFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [previewVideo, setPreviewVideo] = useState<AdminVideoWithPlace | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminVideoWithPlace | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [videosData, placesData] = await Promise.all([
        fetchAdminVideos(),
        fetchPlaceOptions(),
      ]);
      setVideos(videosData);
      setPlaces(placesData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách video review.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, placeFilter, sourceFilter, aspectFilter]);

  const statusCounts = useMemo(() => {
    let published = 0;
    let draft = 0;
    let archived = 0;
    for (const v of videos) {
      if (v.status === 'published') published++;
      else if (v.status === 'draft') draft++;
      else archived++;
    }
    return { all: videos.length, published, draft, archived };
  }, [videos]);

  const filteredVideos = useMemo(() => {
    const query = search.trim().toLowerCase();
    return videos.filter((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (placeFilter !== 'all' && v.place_id !== placeFilter) return false;
      if (sourceFilter !== 'all' && v.source_type !== sourceFilter) return false;
      if (aspectFilter !== 'all' && v.aspect_ratio !== aspectFilter) return false;
      if (!query) return true;
      return (
        v.title.toLowerCase().includes(query) ||
        v.place_name.toLowerCase().includes(query) ||
        v.description.toLowerCase().includes(query)
      );
    });
  }, [videos, search, statusFilter, placeFilter, sourceFilter, aspectFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredVideos.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedVideos = filteredVideos.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const tiktokPreviewParse = useMemo(() => {
    if (form.source_type !== 'tiktok' || !form.tiktok_url.trim()) return null;
    return parseTikTokUrl(form.tiktok_url);
  }, [form.source_type, form.tiktok_url]);

  const openCreateModal = () => {
    if (!canEdit) return;
    setForm({
      ...EMPTY_FORM,
      place_id: placeFilter !== 'all' ? placeFilter : places[0]?.id ?? '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (video: AdminVideoWithPlace) => {
    if (!canEdit) return;
    setForm({
      id: video.id,
      place_id: video.place_id,
      title: video.title,
      source_type: video.source_type,
      tiktok_url: video.source_type === 'tiktok' ? video.source_url : '',
      existing_source_url: video.source_url,
      existing_storage_path: video.storage_path,
      video_file: null,
      thumbnail_url: video.thumbnail_url,
      thumbnail_file: null,
      aspect_ratio: video.aspect_ratio,
      description: video.description,
      display_order: video.display_order,
      status: video.status,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleVideoFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (!file) return;
    const check = validateVideoFile(file);
    if (!check.ok) {
      setFormError(check.error);
      return;
    }
    setFormError('');
    setForm((prev) => ({ ...prev, video_file: file }));
  };

  const handleThumbFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (!file) return;
    const check = validateImageFile(file);
    if (!check.ok) {
      setFormError(check.error);
      return;
    }
    setFormError('');
    setForm((prev) => ({ ...prev, thumbnail_file: file }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit || saving) return;

    setFormError('');
    setSaving(true);
    try {
      const saved = await saveAdminVideo({
        id: form.id,
        place_id: form.place_id,
        title: form.title,
        source_type: form.source_type,
        tiktok_url: form.tiktok_url,
        video_file: form.video_file,
        existing_source_url: form.existing_source_url,
        existing_storage_path: form.existing_storage_path,
        thumbnail_file: form.thumbnail_file,
        thumbnail_url: form.thumbnail_url,
        aspect_ratio: form.aspect_ratio,
        description: form.description,
        display_order: form.display_order,
        status: form.status,
        actorUserId: session?.user?.id ?? null,
      });

      if (form.id) {
        setVideos((prev) => prev.map((row) => (row.id === saved.id ? saved : row)));
        setFeedback({ type: 'success', message: `Đã cập nhật video "${saved.title}".` });
      } else {
        setVideos((prev) => [saved, ...prev]);
        setFeedback({ type: 'success', message: `Đã thêm video review "${saved.title}".` });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu video review.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (video: AdminVideoWithPlace, nextStatus: PublishStatus) => {
    if (!canEdit || busyId || video.status === nextStatus) return;
    setBusyId(video.id);
    setFeedback(null);
    try {
      const updated = await updateVideoStatus(video.id, nextStatus);
      setVideos((prev) =>
        prev.map((row) =>
          row.id === video.id
            ? { ...row, status: updated.status, updated_at: updated.updated_at }
            : row
        )
      );
      setFeedback({
        type: 'success',
        message: `Đã chuyển "${video.title}" sang ${PUBLISH_STATUS_LABELS[nextStatus]}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể đổi trạng thái video.',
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
      await deleteAdminVideo(deleteTarget);
      setVideos((prev) => prev.filter((row) => row.id !== deleteTarget.id));
      setFeedback({ type: 'success', message: `Đã xóa video "${deleteTarget.title}".` });
      setDeleteTarget(null);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể xóa video này.',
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

      {/* Status Tabs + Add Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Lọc video theo trạng thái"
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
              onClick={openCreateModal}
              disabled={places.length === 0}
              title={places.length === 0 ? 'Hãy tạo ít nhất 1 địa điểm trước' : undefined}
              className="h-10 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm Video Review</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Single-Elevation Table Card */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Filters */}
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tiêu đề video hoặc tên địa điểm..."
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-orange-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Lọc theo địa điểm"
              value={placeFilter}
              onChange={(e) => setPlaceFilter(e.target.value)}
              className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-700 max-w-[200px] focus:outline-none focus:border-orange-500"
            >
              <option value="all">Tất cả địa điểm</option>
              {places.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc theo nguồn video"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
              className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-700 focus:outline-none focus:border-orange-500"
            >
              <option value="all">Mọi nguồn</option>
              <option value="tiktok">TikTok</option>
              <option value="uploaded">Video tải lên</option>
            </select>

            <select
              aria-label="Lọc theo tỉ lệ khung hình"
              value={aspectFilter}
              onChange={(e) => setAspectFilter(e.target.value as AspectFilter)}
              className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-700 focus:outline-none focus:border-orange-500"
            >
              <option value="all">Mọi tỉ lệ</option>
              <option value="portrait">Dọc (9:16)</option>
              <option value="landscape">Ngang (16:9)</option>
              <option value="square">Vuông (1:1)</option>
            </select>
          </div>
        </div>

        {/* Table Body */}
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
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-14 rounded-lg bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : paginatedVideos.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
              <Video className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">
                {videos.length === 0 ? 'Chưa có video review nào' : 'Không tìm thấy video phù hợp'}
              </p>
              <p className="text-xs text-slate-500">
                {places.length === 0
                  ? 'Hãy tạo ít nhất một địa điểm ở mục Địa điểm trước khi gắn video review.'
                  : 'Nhúng link TikTok hoặc tải video MP4/WebM để hiển thị review trực tiếp cho người dùng.'}
              </p>
            </div>
            {videos.length === 0 && canEdit && places.length > 0 && (
              <button
                type="button"
                onClick={openCreateModal}
                className="h-10 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm video đầu tiên</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-4">Video</th>
                  <th className="py-3 px-4 hidden md:table-cell">Địa điểm</th>
                  <th className="py-3 px-4 hidden sm:table-cell">Nguồn &amp; Tỉ lệ</th>
                  <th className="py-3 px-4 w-20 hidden lg:table-cell text-right">Thứ tự</th>
                  <th className="py-3 px-4 w-36">Trạng thái</th>
                  <th className="py-3 px-4 w-28 hidden xl:table-cell">Cập nhật</th>
                  <th className="py-3 px-4 w-32 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginatedVideos.map((video) => {
                  const isBusy = busyId === video.id;
                  const hasThumb = Boolean(video.thumbnail_url && isSafeHttpUrl(video.thumbnail_url));
                  return (
                    <tr key={video.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-4 align-middle">
                        <div className="flex items-center gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={() => setPreviewVideo(video)}
                            aria-label={`Xem thử ${video.title}`}
                            className="relative w-12 h-12 rounded-lg bg-slate-900 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center group"
                          >
                            {hasThumb ? (
                              <img
                                src={video.thumbnail_url}
                                alt={video.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover opacity-80 group-hover:opacity-60 transition-opacity"
                              />
                            ) : (
                              <Film className="w-4 h-4 text-slate-400" />
                            )}
                            <span className="absolute inset-0 flex items-center justify-center">
                              <Play className="w-4 h-4 text-white fill-white drop-shadow-xs" />
                            </span>
                          </button>

                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate max-w-[220px] sm:max-w-xs">
                              {video.title}
                            </p>
                            <p className="text-xs text-slate-500 truncate max-w-[220px] sm:max-w-xs mt-0.5">
                              {video.description || video.place_name}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 align-middle hidden md:table-cell">
                        <p className="text-xs font-medium text-slate-800 truncate max-w-[200px]">
                          {video.place_name}
                        </p>
                        {video.place_status && (
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Địa điểm: {PUBLISH_STATUS_LABELS[video.place_status]}
                          </p>
                        )}
                      </td>

                      <td className="py-3 px-4 align-middle hidden sm:table-cell text-xs text-slate-700">
                        <span>{VIDEO_SOURCE_LABELS[video.source_type]}</span>
                        <span className="text-slate-300 mx-1.5">·</span>
                        <span>{VIDEO_ASPECT_LABELS[video.aspect_ratio]}</span>
                      </td>

                      <td className="py-3 px-4 align-middle hidden lg:table-cell text-right font-mono tabular-nums text-xs text-slate-600">
                        {video.display_order}
                      </td>

                      <td className="py-3 px-4 align-middle">
                        {canEdit ? (
                          <div className="inline-flex items-center">
                            <select
                              aria-label={`Trạng thái của ${video.title}`}
                              value={video.status}
                              disabled={isBusy}
                              onChange={(e) =>
                                void handleStatusChange(video, e.target.value as PublishStatus)
                              }
                              className={`h-8 pl-2.5 pr-6 rounded-lg border border-slate-200 bg-white text-xs font-semibold focus:outline-none focus:border-orange-500 disabled:opacity-50 ${statusTextColor(
                                video.status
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
                          <span className={`text-xs font-semibold ${statusTextColor(video.status)}`}>
                            {PUBLISH_STATUS_LABELS[video.status]}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 align-middle hidden xl:table-cell font-mono tabular-nums text-xs text-slate-500">
                        {formatShortDate(video.updated_at)}
                      </td>

                      <td className="py-3 px-4 align-middle text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewVideo(video)}
                            aria-label={`Xem thử ${video.title}`}
                            className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                          >
                            <Play className="w-4 h-4" />
                          </button>

                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(video)}
                                aria-label={`Sửa ${video.title}`}
                                className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-600 hover:text-orange-700 hover:bg-orange-50 transition-colors"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(video)}
                                aria-label={`Xóa ${video.title}`}
                                className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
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
        {!loading && !error && filteredVideos.length > 0 && (
          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              Hiển thị {(currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, filteredVideos.length)} / {filteredVideos.length}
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

      {/* Create / Edit Video Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 overflow-y-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="video-modal-title"
            className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden my-auto max-h-[90vh] flex flex-col"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h2 id="video-modal-title" className="text-base font-bold text-slate-900">
                {form.id ? 'Chỉnh sửa Video Review' : 'Thêm Video Review mới'}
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

            <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
              {formError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label htmlFor="vid-place" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Địa điểm liên kết <span className="text-red-500">*</span>
                </label>
                <select
                  id="vid-place"
                  required
                  value={form.place_id}
                  onChange={(e) => setForm((prev) => ({ ...prev, place_id: e.target.value }))}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-orange-500"
                >
                  <option value="">— Chọn địa điểm —</option>
                  {places.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({PUBLISH_STATUS_LABELS[p.status]})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="vid-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Tiêu đề video <span className="text-red-500">*</span>
                </label>
                <input
                  id="vid-title"
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="VD: Review không gian sân vườn buổi tối siêu chill"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500"
                />
              </div>

              {/* Source Type Segmented Switch */}
              <div>
                <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nguồn video
                </span>
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, source_type: 'tiktok' }))}
                    className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                      form.source_type === 'tiktok'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Nhúng TikTok</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, source_type: 'uploaded' }))}
                    className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                      form.source_type === 'uploaded'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Tải MP4 / WebM</span>
                  </button>
                </div>
              </div>

              {form.source_type === 'tiktok' ? (
                <div className="space-y-2">
                  <label htmlFor="vid-tiktok" className="block text-xs font-semibold text-slate-700">
                    Đường dẫn TikTok <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="vid-tiktok"
                    type="url"
                    required
                    value={form.tiktok_url}
                    onChange={(e) => setForm((prev) => ({ ...prev, tiktok_url: e.target.value }))}
                    placeholder="https://www.tiktok.com/@username/video/7345678901234567890"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 font-mono text-xs text-slate-900 focus:outline-none focus:border-orange-500"
                  />
                  {tiktokPreviewParse && (
                    <p
                      className={`text-xs ${
                        !tiktokPreviewParse.valid
                          ? 'text-red-600'
                          : tiktokPreviewParse.isShortLink
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {!tiktokPreviewParse.valid
                        ? tiktokPreviewParse.error
                        : tiktokPreviewParse.isShortLink
                          ? 'Link rút gọn TikTok hợp lệ (mở ngoài app). Dán link đầy đủ có /video/<ID> để phát nhúng trực tiếp.'
                          : `Đã nhận diện mã video ${tiktokPreviewParse.videoId} — sẵn sàng nhúng phát trực tiếp.`}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Tệp video (MP4 hoặc WebM, tối đa 50 MB) <span className="text-red-500">*</span>
                  </label>
                  <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 hover:border-slate-400 p-4 cursor-pointer text-center transition-colors">
                    <Upload className="w-5 h-5 text-slate-400" />
                    <span className="text-xs font-medium text-slate-700">
                      {form.video_file
                        ? `${form.video_file.name} (${formatFileSize(form.video_file.size)})`
                        : form.existing_storage_path
                          ? 'Đã có video trên Storage — bấm để chọn tệp mới thay thế'
                          : 'Chọn tệp MP4 hoặc WebM từ máy tính'}
                    </span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm"
                      onChange={handleVideoFileChange}
                      className="hidden"
                    />
                  </label>
                </div>
              )}

              {/* Aspect Ratio & Order & Status */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="vid-aspect" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Tỉ lệ khung hình
                  </label>
                  <select
                    id="vid-aspect"
                    value={form.aspect_ratio}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        aspect_ratio: e.target.value as VideoAspectRatio,
                      }))
                    }
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-orange-500"
                  >
                    <option value="portrait">Dọc (9:16)</option>
                    <option value="landscape">Ngang (16:9)</option>
                    <option value="square">Vuông (1:1)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="vid-order" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Thứ tự
                  </label>
                  <input
                    id="vid-order"
                    type="number"
                    value={form.display_order}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        display_order: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:border-orange-500"
                  />
                </div>

                <div>
                  <label htmlFor="vid-status" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Trạng thái
                  </label>
                  <select
                    id="vid-status"
                    value={form.status}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, status: e.target.value as PublishStatus }))
                    }
                    className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-orange-500"
                  >
                    <option value="draft">Nháp</option>
                    <option value="published">Đã xuất bản</option>
                    <option value="archived">Lưu trữ</option>
                  </select>
                </div>
              </div>

              {/* Optional Custom Thumbnail */}
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-700">
                  Ảnh bìa video (tùy chọn, JPG/PNG/WebP tối đa 10 MB)
                </span>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="url"
                    value={form.thumbnail_url}
                    onChange={(e) => setForm((prev) => ({ ...prev, thumbnail_url: e.target.value }))}
                    placeholder="Hoặc dán URL ảnh https://..."
                    className="flex-1 h-10 px-3 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-orange-500"
                  />
                  <label className="h-10 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{form.thumbnail_file ? form.thumbnail_file.name : 'Tải ảnh bìa'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      onChange={handleThumbFileChange}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label htmlFor="vid-desc" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Mô tả ngắn
                </label>
                <textarea
                  id="vid-desc"
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Ghi chú điểm hay trong video review..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500"
                />
              </div>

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
                  <span>{form.id ? 'Lưu thay đổi' : 'Thêm video'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Video Preview Modal */}
      {previewVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/65">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 truncate">{previewVideo.title}</h2>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {previewVideo.place_name} · {VIDEO_SOURCE_LABELS[previewVideo.source_type]} ·{' '}
                  {VIDEO_ASPECT_LABELS[previewVideo.aspect_ratio]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewVideo(null)}
                aria-label="Đóng xem thử"
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 bg-slate-950 flex items-center justify-center overflow-y-auto">
              {previewVideo.source_type === 'uploaded' && isSafeHttpUrl(previewVideo.source_url) ? (
                <div
                  className={`w-full overflow-hidden rounded-xl bg-black ${
                    previewVideo.aspect_ratio === 'portrait'
                      ? 'max-w-[320px] aspect-9/16'
                      : previewVideo.aspect_ratio === 'square'
                        ? 'max-w-[420px] aspect-square'
                        : 'aspect-video'
                  }`}
                >
                  <video
                    src={previewVideo.source_url}
                    poster={
                      previewVideo.thumbnail_url && isSafeHttpUrl(previewVideo.thumbnail_url)
                        ? previewVideo.thumbnail_url
                        : undefined
                    }
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-contain bg-black"
                  />
                </div>
              ) : previewVideo.source_type === 'tiktok' &&
                isSafeTikTokEmbedUrl(
                  getTikTokPlayerUrl(previewVideo.embed_url, previewVideo.source_url) ||
                    previewVideo.embed_url
                ) ? (
                <div className="relative w-[290px] aspect-[9/16] shrink-0 rounded-2xl overflow-hidden bg-black border-0">
                  <iframe
                    src={
                      getTikTokPlayerUrl(previewVideo.embed_url, previewVideo.source_url) ||
                      previewVideo.embed_url
                    }
                    title={previewVideo.title}
                    className="absolute inset-0 block w-full h-full border-0 bg-black"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                  />
                </div>
              ) : (
                <div className="py-10 text-center space-y-3 text-slate-300 max-w-sm">
                  <p className="text-sm font-medium text-white">
                    Không thể nhúng trực tiếp đường dẫn rút gọn này
                  </p>
                  <p className="text-xs text-slate-400">
                    Mở trực tiếp trên TikTok để xem hoặc cập nhật lại bằng link đầy đủ có{' '}
                    <span className="font-mono">/video/&lt;ID&gt;</span>.
                  </p>
                  {previewVideo.source_url && isSafeHttpUrl(previewVideo.source_url) && (
                    <a
                      href={previewVideo.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold"
                    >
                      <span>Mở link gốc</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              )}
            </div>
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
            <h2 className="text-base font-bold text-slate-900">Xác nhận xóa video</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Bạn có chắc muốn xóa video{' '}
              <span className="font-semibold text-slate-900">"{deleteTarget.title}"</span>?
              {deleteTarget.storage_path
                ? ' Tệp video trong Supabase Storage cũng sẽ bị xóa.'
                : ''}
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
                <span>Xóa video</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
