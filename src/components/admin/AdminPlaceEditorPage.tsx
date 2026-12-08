import { ChangeEvent, DragEvent, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Save,
  Star,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import { formatFileSize, validateImageFile } from '../../lib/mediaValidation';
import { navigateTo } from '../../lib/navigation';
import { isSafeHttpUrl, slugifyVietnamese } from '../../lib/supabase';
import {
  deletePlaceImage,
  fetchAdminPlaceDetail,
  reorderPlaceImages,
  saveAdminPlace,
  setPrimaryPlaceImage,
  uploadPlaceImages,
} from '../../services/adminPlacesService';
import { fetchAreas, fetchCategories, fetchTags } from '../../services/adminTaxonomyService';
import {
  AreaRow,
  CategoryRow,
  PlaceImageRow,
  PlaceVideoRow,
  PUBLISH_STATUS_LABELS,
  PublishStatus,
  TagRow,
  VIDEO_ASPECT_LABELS,
  VIDEO_SOURCE_LABELS,
} from '../../types/admin';

interface AdminPlaceEditorPageProps {
  placeId?: string;
}

interface PendingImage {
  id: string;
  file: File;
  previewUrl: string;
}

interface PlaceFormState {
  name: string;
  slug: string;
  slugTouched: boolean;
  short_description: string;
  description: string;
  address: string;
  area_id: string;
  latitude: string;
  longitude: string;
  google_maps_url: string;
  min_price: string;
  max_price: string;
  price_unit: string;
  price_note: string;
  status: PublishStatus;
  category_ids: string[];
  tag_ids: string[];
}

const INITIAL_FORM: PlaceFormState = {
  name: '',
  slug: '',
  slugTouched: false,
  short_description: '',
  description: '',
  address: '',
  area_id: '',
  latitude: '',
  longitude: '',
  google_maps_url: '',
  min_price: '0',
  max_price: '0',
  price_unit: 'đồng/người',
  price_note: '',
  status: 'draft',
  category_ids: [],
  tag_ids: [],
};

export function AdminPlaceEditorPage({ placeId }: AdminPlaceEditorPageProps) {
  const { canEdit, session } = useAdminAuth();
  const isEditing = Boolean(placeId);

  const [areas, setAreas] = useState<AreaRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [tags, setTags] = useState<TagRow[]>([]);
  const [form, setForm] = useState<PlaceFormState>(INITIAL_FORM);
  const [images, setImages] = useState<PlaceImageRow[]>([]);
  const [videos, setVideos] = useState<PlaceVideoRow[]>([]);
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [imageBusyId, setImageBusyId] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    return () => {
      pendingUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [areasData, categoriesData, tagsData] = await Promise.all([
        fetchAreas(),
        fetchCategories(),
        fetchTags(),
      ]);
      setAreas(areasData);
      setCategories(categoriesData);
      setTags(tagsData);

      if (placeId) {
        const detail = await fetchAdminPlaceDetail(placeId);
        setForm({
          name: detail.name,
          slug: detail.slug,
          slugTouched: true,
          short_description: detail.short_description,
          description: detail.description,
          address: detail.address,
          area_id: detail.area_id ?? '',
          latitude: detail.latitude !== null ? String(detail.latitude) : '',
          longitude: detail.longitude !== null ? String(detail.longitude) : '',
          google_maps_url: detail.google_maps_url,
          min_price: String(detail.min_price ?? 0),
          max_price: String(detail.max_price ?? 0),
          price_unit: detail.price_unit || 'đồng/người',
          price_note: detail.price_note,
          status: detail.status,
          category_ids: detail.category_ids,
          tag_ids: detail.tag_ids,
        });
        setImages(detail.images);
        setVideos(detail.videos);
      } else {
        setForm(INITIAL_FORM);
        setImages([]);
        setVideos([]);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Không thể tải dữ liệu địa điểm.');
    } finally {
      setLoading(false);
    }
  }, [placeId]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const handleNameChange = (value: string) => {
    setForm((prev) => ({
      ...prev,
      name: value,
      slug: prev.slugTouched ? prev.slug : slugifyVietnamese(value),
    }));
  };

  const toggleSelection = (field: 'category_ids' | 'tag_ids', id: string) => {
    if (!canEdit) return;
    setForm((prev) => {
      const exists = prev[field].includes(id);
      return {
        ...prev,
        [field]: exists ? prev[field].filter((item) => item !== id) : [...prev[field], id],
      };
    });
  };

  const handleFilesChosen = async (fileList: FileList | null) => {
    if (!canEdit || !fileList || fileList.length === 0) return;
    const files = Array.from(fileList);

    // Validate all chosen files immediately
    for (const f of files) {
      const check = validateImageFile(f);
      if (!check.ok) {
        setFeedback({ type: 'error', message: check.error });
        return;
      }
    }

    setFeedback(null);

    if (placeId) {
      // Upload directly to Supabase Storage for existing place
      setUploadingImages(true);
      try {
        const hasThumb = images.some((img) => img.is_thumbnail);
        const startOrder =
          images.reduce((max, img) => Math.max(max, img.display_order), -1) + 1;
        const { uploaded } = await uploadPlaceImages(placeId, files, startOrder, hasThumb);
        setImages((prev) => [...prev, ...uploaded]);
        setFeedback({
          type: 'success',
          message: `Đã tải lên ${uploaded.length} ảnh vào Storage bucket place-images.`,
        });
      } catch (err) {
        setFeedback({
          type: 'error',
          message: err instanceof Error ? err.message : 'Không thể tải ảnh lên.',
        });
      } finally {
        setUploadingImages(false);
      }
    } else {
      // Queue files locally until new place is created, then upload automatically
      const queued: PendingImage[] = files.map((file) => {
        const previewUrl = URL.createObjectURL(file);
        pendingUrlsRef.current.push(previewUrl);
        return {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          previewUrl,
        };
      });
      setPendingImages((prev) => [...prev, ...queued]);
    }
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    void handleFilesChosen(e.target.files);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    void handleFilesChosen(e.dataTransfer.files);
  };

  const removePendingImage = (id: string) => {
    setPendingImages((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const handleSetPrimaryImage = async (img: PlaceImageRow) => {
    if (!canEdit || !placeId || imageBusyId || img.is_thumbnail) return;
    setImageBusyId(img.id);
    setFeedback(null);
    try {
      await setPrimaryPlaceImage(placeId, img);
      setImages((prev) =>
        prev.map((row) => ({ ...row, is_thumbnail: row.id === img.id }))
      );
      setFeedback({ type: 'success', message: 'Đã cập nhật ảnh đại diện chính.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể đổi ảnh đại diện.',
      });
    } finally {
      setImageBusyId(null);
    }
  };

  const handleMoveImage = async (index: number, direction: 'left' | 'right') => {
    if (!canEdit || !placeId || imageBusyId) return;
    const swapIndex = direction === 'left' ? index - 1 : index + 1;
    if (swapIndex < 0 || swapIndex >= images.length) return;

    const reordered = [...images];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(swapIndex, 0, moved);
    const withOrder = reordered.map((row, idx) => ({ ...row, display_order: idx }));

    setImageBusyId(moved.id);
    try {
      await reorderPlaceImages(withOrder);
      setImages(withOrder);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể sắp xếp lại thứ tự ảnh.',
      });
    } finally {
      setImageBusyId(null);
    }
  };

  const handleDeleteImage = async (img: PlaceImageRow) => {
    if (!canEdit || !placeId || imageBusyId) return;
    setImageBusyId(img.id);
    setFeedback(null);
    try {
      const remaining = images.filter((row) => row.id !== img.id);
      const { nextThumbnailId } = await deletePlaceImage(placeId, img, remaining);
      setImages(
        remaining.map((row) => ({
          ...row,
          is_thumbnail: nextThumbnailId ? row.id === nextThumbnailId : row.is_thumbnail,
        }))
      );
      setFeedback({ type: 'success', message: 'Đã xóa ảnh khỏi địa điểm và Supabase Storage.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể xóa ảnh.',
      });
    } finally {
      setImageBusyId(null);
    }
  };

  const submitForm = async (overrideStatus?: PublishStatus) => {
    if (!canEdit || saving) return;
    setFeedback(null);

    const parsedLat = form.latitude.trim() === '' ? null : Number(form.latitude);
    const parsedLng = form.longitude.trim() === '' ? null : Number(form.longitude);
    if (parsedLat !== null && !Number.isFinite(parsedLat)) {
      setFeedback({ type: 'error', message: 'Vĩ độ (Latitude) phải là số hợp lệ.' });
      return;
    }
    if (parsedLng !== null && !Number.isFinite(parsedLng)) {
      setFeedback({ type: 'error', message: 'Kinh độ (Longitude) phải là số hợp lệ.' });
      return;
    }

    const minPrice = Number(form.min_price) || 0;
    const maxPrice = Number(form.max_price) || 0;
    if (maxPrice < minPrice) {
      setFeedback({
        type: 'error',
        message: 'Giá tối đa không được nhỏ hơn giá tối thiểu.',
      });
      return;
    }

    const targetStatus = overrideStatus ?? form.status;

    setSaving(true);
    try {
      const saved = await saveAdminPlace({
        id: placeId ?? null,
        name: form.name,
        slug: form.slug,
        short_description: form.short_description,
        description: form.description,
        address: form.address,
        area_id: form.area_id || null,
        latitude: parsedLat,
        longitude: parsedLng,
        google_maps_url: form.google_maps_url,
        min_price: minPrice,
        max_price: maxPrice,
        price_unit: form.price_unit,
        price_note: form.price_note,
        status: targetStatus,
        category_ids: form.category_ids,
        tag_ids: form.tag_ids,
        actorUserId: session?.user?.id ?? null,
      });

      setForm((prev) => ({ ...prev, status: saved.status, slug: saved.slug, slugTouched: true }));

      // Upload queued images when creating a brand new place
      if (!placeId && pendingImages.length > 0) {
        const filesToUpload = pendingImages.map((p) => p.file);
        try {
          await uploadPlaceImages(saved.id, filesToUpload, 0, false);
          pendingImages.forEach((p) => URL.revokeObjectURL(p.previewUrl));
          setPendingImages([]);
        } catch (uploadErr) {
          setFeedback({
            type: 'error',
            message: `Đã tạo địa điểm "${saved.name}", nhưng lỗi khi tải ảnh: ${
              uploadErr instanceof Error ? uploadErr.message : 'Lỗi Storage'
            }`,
          });
          navigateTo(`/admin/places/${encodeURIComponent(saved.id)}`, true);
          return;
        }
      }

      if (!placeId) {
        navigateTo(`/admin/places/${encodeURIComponent(saved.id)}`, true);
      } else {
        setFeedback({
          type: 'success',
          message: `Đã lưu địa điểm "${saved.name}" (${PUBLISH_STATUS_LABELS[saved.status]}).`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể lưu thông tin địa điểm.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitForm();
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 flex items-center justify-center gap-3 text-slate-600">
        <Loader2 className="w-5 h-5 text-orange-600 animate-spin" />
        <span className="text-sm font-medium">Đang tải thông tin địa điểm...</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
        <AlertCircle className="w-6 h-6 text-red-500 mx-auto" />
        <p className="text-sm font-semibold text-slate-900">{loadError}</p>
        <button
          type="button"
          onClick={() => navigateTo('/admin/places')}
          className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại danh sách</span>
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleFormSubmit} className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigateTo('/admin/places')}
          className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium inline-flex items-center gap-1.5 self-start whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại danh sách</span>
        </button>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            {form.status !== 'draft' && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void submitForm('draft')}
                className="h-10 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                Chuyển về nháp
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{isEditing ? 'Lưu thay đổi' : 'Lưu nháp'}</span>
            </button>
            {form.status !== 'published' && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void submitForm('published')}
                className="h-10 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Xuất bản ngay</span>
              </button>
            )}
          </div>
        )}
      </div>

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

      {/* 2-Column Responsive Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Main Column (2/3) */}
        <div className="lg:col-span-2 space-y-6">
          {/* Basic Info */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Thông tin cơ bản</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="place-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Tên địa điểm <span className="text-red-500">*</span>
                </label>
                <input
                  id="place-name"
                  type="text"
                  required
                  disabled={!canEdit}
                  value={form.name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="VD: Cà Phê Sân Vườn Lá Xanh"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
                />
              </div>

              <div>
                <label htmlFor="place-slug" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Slug URL <span className="text-red-500">*</span>
                </label>
                <input
                  id="place-slug"
                  type="text"
                  required
                  disabled={!canEdit}
                  value={form.slug}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, slug: e.target.value, slugTouched: true }))
                  }
                  placeholder="ca-phe-san-vuon-la-xanh"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 font-mono text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
                />
              </div>
            </div>

            <div>
              <label htmlFor="place-short" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Mô tả ngắn (hiển thị trên thẻ quẹt Tinder)
              </label>
              <input
                id="place-short"
                type="text"
                disabled={!canEdit}
                value={form.short_description}
                onChange={(e) => setForm((prev) => ({ ...prev, short_description: e.target.value }))}
                placeholder="1-2 câu nổi bật về không gian, món ngon hoặc điểm thu hút..."
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label htmlFor="place-desc" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Mô tả chi tiết
              </label>
              <textarea
                id="place-desc"
                rows={4}
                disabled={!canEdit}
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Mô tả đầy đủ về địa điểm, giờ mở cửa, chỗ gửi xe, lưu ý cho nhóm đông..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
              />
            </div>
          </section>

          {/* Address & Coordinates */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Vị trí &amp; Bản đồ</h2>

            <div>
              <label htmlFor="place-address" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Địa chỉ cụ thể
              </label>
              <input
                id="place-address"
                type="text"
                disabled={!canEdit}
                value={form.address}
                onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
                placeholder="Số nhà, tên đường, phường/xã, quận/huyện..."
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="place-maps" className="block text-xs font-semibold text-slate-700">
                  Link Google Maps
                </label>
                {form.google_maps_url && isSafeHttpUrl(form.google_maps_url) && (
                  <a
                    href={form.google_maps_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-medium text-orange-600 hover:text-orange-700 inline-flex items-center gap-1"
                  >
                    <span>Kiểm tra link</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <input
                id="place-maps"
                type="url"
                disabled={!canEdit}
                value={form.google_maps_url}
                onChange={(e) => setForm((prev) => ({ ...prev, google_maps_url: e.target.value }))}
                placeholder="https://maps.google.com/..."
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="place-lat" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Vĩ độ (Latitude)
                </label>
                <input
                  id="place-lat"
                  type="number"
                  step="any"
                  disabled={!canEdit}
                  value={form.latitude}
                  onChange={(e) => setForm((prev) => ({ ...prev, latitude: e.target.value }))}
                  placeholder="10.8700"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
                />
              </div>

              <div>
                <label htmlFor="place-lng" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Kinh độ (Longitude)
                </label>
                <input
                  id="place-lng"
                  type="number"
                  step="any"
                  disabled={!canEdit}
                  value={form.longitude}
                  onChange={(e) => setForm((prev) => ({ ...prev, longitude: e.target.value }))}
                  placeholder="106.8030"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
                />
              </div>
            </div>
          </section>

          {/* Multi-Image Storage Upload & Gallery */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Thư viện hình ảnh</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Hỗ trợ tải nhiều ảnh JPG, PNG, WebP, AVIF (tối đa 10 MB/ảnh) lên Supabase Storage.
                </p>
              </div>
              <span className="font-mono tabular-nums text-xs text-slate-500">
                {images.length + pendingImages.length} ảnh
              </span>
            </div>

            {canEdit && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
                  dragActive
                    ? 'border-orange-500 bg-orange-50/50'
                    : 'border-slate-300 bg-slate-50/50 hover:border-slate-400'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  multiple
                  onChange={handleInputChange}
                  className="hidden"
                />
                <div className="flex flex-col items-center gap-2">
                  {uploadingImages ? (
                    <Loader2 className="w-6 h-6 text-orange-600 animate-spin" />
                  ) : (
                    <Upload className="w-6 h-6 text-slate-400" />
                  )}
                  <p className="text-sm font-medium text-slate-700">
                    {uploadingImages
                      ? 'Đang tải hình ảnh lên Supabase Storage...'
                      : 'Kéo thả nhiều ảnh vào đây hoặc chọn từ máy'}
                  </p>
                  <button
                    type="button"
                    disabled={uploadingImages}
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-1 h-9 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 disabled:opacity-50"
                  >
                    Chọn hình ảnh
                  </button>
                </div>
              </div>
            )}

            {/* Existing Uploaded Images (Edit Mode) */}
            {images.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {images.map((img, index) => {
                  const busy = imageBusyId === img.id;
                  return (
                    <div
                      key={img.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden flex flex-col"
                    >
                      <div className="relative aspect-4/3 bg-slate-200 overflow-hidden">
                        <img
                          src={img.image_url}
                          alt={`Ảnh ${index + 1} của ${form.name || 'địa điểm'}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        {img.is_thumbnail && (
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-orange-600 text-white text-[11px] font-semibold">
                            Ảnh đại diện
                          </span>
                        )}
                      </div>

                      {canEdit && (
                        <div className="p-2 flex items-center justify-between gap-1 bg-white border-t border-slate-200">
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              disabled={busy || index === 0}
                              onClick={() => void handleMoveImage(index, 'left')}
                              aria-label="Di chuyển ảnh sang trái"
                              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                            >
                              <ArrowLeft className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busy || index === images.length - 1}
                              onClick={() => void handleMoveImage(index, 'right')}
                              aria-label="Di chuyển ảnh sang phải"
                              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                            >
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            {!img.is_thumbnail && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleSetPrimaryImage(img)}
                                title="Đặt làm ảnh đại diện"
                                className="h-8 px-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700 inline-flex items-center gap-1 disabled:opacity-40"
                              >
                                <Star className="w-3.5 h-3.5" />
                                <span>Đặt bìa</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDeleteImage(img)}
                              aria-label="Xóa ảnh"
                              className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                            >
                              {busy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Queued Images for New Place */}
            {pendingImages.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-600">
                  Ảnh chờ tải lên ngay khi lưu địa điểm mới (ảnh đầu tiên sẽ tự làm ảnh đại diện):
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {pendingImages.map((item, idx) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 bg-white overflow-hidden"
                    >
                      <div className="relative aspect-4/3 bg-slate-100">
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="w-full h-full object-cover"
                        />
                        {idx === 0 && (
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-slate-900/80 text-white text-[11px] font-medium">
                            Sẽ làm ảnh bìa
                          </span>
                        )}
                      </div>
                      <div className="px-2.5 py-2 flex items-center justify-between gap-2 text-xs">
                        <span className="truncate text-slate-600 font-mono">
                          {formatFileSize(item.file.size)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removePendingImage(item.id)}
                          aria-label="Bỏ ảnh này"
                          className="text-slate-500 hover:text-red-600 p-1"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {images.length === 0 && pendingImages.length === 0 && (
              <div className="py-6 text-center text-xs text-slate-500 flex flex-col items-center gap-1.5">
                <ImageIcon className="w-5 h-5 text-slate-300" />
                <span>Chưa có hình ảnh nào cho địa điểm này.</span>
              </div>
            )}
          </section>

          {/* Linked Videos summary when editing */}
          {isEditing && (
            <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Video Review liên kết</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Các video review (TikTok hoặc tải lên) gắn với địa điểm này.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('/admin/videos')}
                  className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Quản lý Video</span>
                </button>
              </div>

              {videos.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  Chưa có video review nào. Vào mục Video Review để thêm link TikTok hoặc tải video
                  MP4/WebM.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 text-sm">
                  {videos.map((v) => (
                    <li key={v.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 truncate">{v.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {VIDEO_SOURCE_LABELS[v.source_type]} · {VIDEO_ASPECT_LABELS[v.aspect_ratio]}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          v.status === 'published'
                            ? 'text-emerald-700'
                            : v.status === 'draft'
                              ? 'text-amber-700'
                              : 'text-slate-500'
                        }`}
                      >
                        {PUBLISH_STATUS_LABELS[v.status]}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>

        {/* Right Sidebar Column (1/3) */}
        <div className="space-y-6">
          {/* Publishing Status */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Trạng thái xuất bản</h2>
            <select
              aria-label="Trạng thái xuất bản"
              disabled={!canEdit}
              value={form.status}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, status: e.target.value as PublishStatus }))
              }
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
            >
              <option value="draft">Nháp (chỉ Admin thấy)</option>
              <option value="published">Đã xuất bản (hiện trên User Web App)</option>
              <option value="archived">Lưu trữ (ẩn khỏi User Web App)</option>
            </select>
            <p className="text-xs text-slate-500 leading-relaxed">
              Chỉ địa điểm ở trạng thái <strong>Đã xuất bản</strong> mới được hiển thị công khai
              cho người dùng quẹt chọn.
            </p>
          </section>

          {/* Area, Categories & Tags */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Phân loại</h2>

            <div>
              <label htmlFor="place-area" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Khu vực
              </label>
              <select
                id="place-area"
                disabled={!canEdit}
                value={form.area_id}
                onChange={(e) => setForm((prev) => ({ ...prev, area_id: e.target.value }))}
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
              >
                <option value="">— Chọn khu vực —</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} {!a.is_active ? '(đang tắt)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-2">
                Danh mục hoạt động (chọn nhiều)
              </span>
              {categories.length === 0 ? (
                <p className="text-xs text-slate-400">Chưa có danh mục nào.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((cat) => {
                    const selected = form.category_ids.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => toggleSelection('category_ids', cat.id)}
                        className={`h-9 px-3 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
                          selected
                            ? 'border-orange-500 bg-orange-50 text-orange-700 font-semibold'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-2">
                Tags nổi bật
              </span>
              {tags.length === 0 ? (
                <p className="text-xs text-slate-400">Chưa có tag nào.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((tag) => {
                    const selected = form.tag_ids.includes(tag.id);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => toggleSelection('tag_ids', tag.id)}
                        className={`h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
                          selected
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {tag.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Pricing */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Chi phí dự kiến</h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="place-min-price" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Giá từ (VNĐ)
                </label>
                <input
                  id="place-min-price"
                  type="number"
                  min={0}
                  step={1000}
                  disabled={!canEdit}
                  value={form.min_price}
                  onChange={(e) => setForm((prev) => ({ ...prev, min_price: e.target.value }))}
                  className="w-full h-11 px-3 rounded-xl border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
                />
              </div>

              <div>
                <label htmlFor="place-max-price" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Đến (VNĐ)
                </label>
                <input
                  id="place-max-price"
                  type="number"
                  min={0}
                  step={1000}
                  disabled={!canEdit}
                  value={form.max_price}
                  onChange={(e) => setForm((prev) => ({ ...prev, max_price: e.target.value }))}
                  className="w-full h-11 px-3 rounded-xl border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
                />
              </div>
            </div>

            <div>
              <label htmlFor="place-price-unit" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Đơn vị tính
              </label>
              <input
                id="place-price-unit"
                type="text"
                disabled={!canEdit}
                value={form.price_unit}
                onChange={(e) => setForm((prev) => ({ ...prev, price_unit: e.target.value }))}
                placeholder="đồng/người, đồng/giờ, đồng/bàn..."
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label htmlFor="place-price-note" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Ghi chú giá
              </label>
              <input
                id="place-price-note"
                type="text"
                disabled={!canEdit}
                value={form.price_note}
                onChange={(e) => setForm((prev) => ({ ...prev, price_note: e.target.value }))}
                placeholder="VD: Miễn phí gửi xe, giảm 10% sinh viên..."
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
              />
            </div>
          </section>
        </div>
      </div>
    </form>
  );
}
