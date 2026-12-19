import { ChangeEvent, DragEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Clipboard,
  ExternalLink,
  History,
  Image as ImageIcon,
  Link2,
  Loader2,
  MapPin,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { buildCategoryTree, inferPriceRangeFromVnd } from '../../constants/placeTaxonomy';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import {
  compressImageToWebp,
  extractImagesFromClipboard,
  fetchRemoteImageAsFile,
} from '../../lib/imagePasteHelper';
import { formatFileSize, parseTikTokUrl, validateImageFile } from '../../lib/mediaValidation';
import { extractIntentFromTitle } from '../../utils/placeRanking';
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
import { fetchAreas, fetchCategories, fetchTags, isCategoryMigration003Missing } from '../../services/adminTaxonomyService';
import { AdminTaxonomyMigrationBanner } from './AdminTaxonomyMigrationBanner';
import { saveAdminVideo } from '../../services/adminVideosService';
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
  capacity_note: string;
  is_featured: boolean;
  status: PublishStatus;
  category_ids: string[];
  tag_ids: string[];
}

const PRICE_PRESETS_K: Array<{ label: string; minK: number; maxK: number }> = [
  { label: 'Miễn phí', minK: 0, maxK: 0 },
  { label: '30k – 80k', minK: 30, maxK: 80 },
  { label: '80k – 150k', minK: 80, maxK: 150 },
  { label: '150k – 300k', minK: 150, maxK: 300 },
  { label: '300k – 500k', minK: 300, maxK: 500 },
  { label: '500k – 1tr', minK: 500, maxK: 1000 },
];

function vndToKString(vnd: number | null | undefined): string {
  const num = Number(vnd) || 0;
  if (num <= 0) return '0';
  const k = num / 1000;
  return Number.isInteger(k) ? String(k) : String(Math.round(k * 10) / 10);
}

function kStringToVnd(raw: string): number {
  const cleaned = raw.trim().replace(/,/g, '.');
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 1000);
}

function formatPreviewVndRange(minKStr: string, maxKStr: string): string {
  const minVnd = kStringToVnd(minKStr);
  const maxVnd = kStringToVnd(maxKStr);
  if (minVnd <= 0 && maxVnd <= 0) return 'Miễn phí / Chưa cập nhật giá';
  if (maxVnd <= minVnd) return `${minVnd.toLocaleString('vi-VN')} ₫ / người`;
  return `${minVnd.toLocaleString('vi-VN')} ₫ – ${maxVnd.toLocaleString('vi-VN')} ₫ / người`;
}

const FLASH_FEEDBACK_KEY = 'chotkeo_admin_place_flash_v1';
const DRAFT_STORAGE_PREFIX = 'chotkeo_admin_place_draft_v1:';
const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface PlaceDraftPayload {
  form: PlaceFormState;
  quickTikTokUrl: string;
  quickTikTokTitle: string;
  savedAt: number;
}

function getPlaceDraftKey(placeId?: string): string {
  return `${DRAFT_STORAGE_PREFIX}${placeId ?? 'new'}`;
}

function serializeEditorSnapshot(
  form: PlaceFormState,
  quickTikTokUrl: string,
  quickTikTokTitle: string
): string {
  return JSON.stringify({ form, quickTikTokUrl, quickTikTokTitle });
}

function readPlaceDraft(key: string, fallbackForm: PlaceFormState): PlaceDraftPayload | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PlaceDraftPayload>;
    if (!parsed || typeof parsed !== 'object' || !parsed.form || typeof parsed.form !== 'object') {
      window.localStorage.removeItem(key);
      return null;
    }
    const savedAt = typeof parsed.savedAt === 'number' ? parsed.savedAt : 0;
    if (!savedAt || Date.now() - savedAt > DRAFT_TTL_MS) {
      window.localStorage.removeItem(key);
      return null;
    }
    const mergedForm: PlaceFormState = {
      ...fallbackForm,
      ...parsed.form,
      category_ids: Array.isArray(parsed.form.category_ids)
        ? parsed.form.category_ids.filter((id): id is string => typeof id === 'string')
        : fallbackForm.category_ids,
      tag_ids: Array.isArray(parsed.form.tag_ids)
        ? parsed.form.tag_ids.filter((id): id is string => typeof id === 'string')
        : fallbackForm.tag_ids,
    };
    return {
      form: mergedForm,
      quickTikTokUrl: typeof parsed.quickTikTokUrl === 'string' ? parsed.quickTikTokUrl : '',
      quickTikTokTitle: typeof parsed.quickTikTokTitle === 'string' ? parsed.quickTikTokTitle : '',
      savedAt,
    };
  } catch {
    return null;
  }
}

function writePlaceDraft(key: string, payload: PlaceDraftPayload): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // Ignore quota or private-mode storage errors
  }
}

function clearPlaceDraft(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

function formatDraftSavedTime(ts: number): string {
  try {
    const d = new Date(ts);
    const now = new Date();
    const isSameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    return isSameDay
      ? d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          day: '2-digit',
          month: '2-digit',
        });
  } catch {
    return '';
  }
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
  capacity_note: '',
  is_featured: false,
  status: 'published',
  category_ids: [],
  tag_ids: [],
};

/**
 * Extracts latitude and longitude from common Google Maps URLs
 * (e.g. `/@10.776889,106.700806,17z`, `!3d10.776!4d106.700`, `?q=10.776,106.700`).
 */
function extractCoordsFromGoogleMapsUrl(rawUrl: string): { lat: string; lng: string } | null {
  const url = rawUrl.trim();
  if (!url) return null;

  const patterns = [
    /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/,
    /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/,
    /[?&](?:q|ll|query)=(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/,
  ];

  for (const regex of patterns) {
    const match = url.match(regex);
    if (!match) continue;
    const lat = Number(match[1]);
    const lng = Number(match[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { lat: lat.toFixed(6), lng: lng.toFixed(6) };
    }
  }
  return null;
}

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

  // Quick TikTok review link state
  const [quickTikTokUrl, setQuickTikTokUrl] = useState('');
  const [quickTikTokTitle, setQuickTikTokTitle] = useState('');
  const [addingTikTok, setAddingTikTok] = useState(false);

  // Quick Image URL Mirror state (paste link -> save to Supabase Storage)
  const [pasteImageUrl, setPasteImageUrl] = useState('');
  const [importingImageUrl, setImportingImageUrl] = useState(false);
  const [autoSuggestHint, setAutoSuggestHint] = useState('');

  // UX enhancements & local draft autosave
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [autoCoordsHint, setAutoCoordsHint] = useState('');
  const [draftRestoredAt, setDraftRestoredAt] = useState<number | null>(null);
  const [draftLastSavedAt, setDraftLastSavedAt] = useState<number | null>(null);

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
  const baselineFormRef = useRef<PlaceFormState>(INITIAL_FORM);
  const baselineSnapshotRef = useRef<string>('');
  const justSavedRef = useRef(false);

  const draftStorageKey = getPlaceDraftKey(placeId);

  useEffect(() => {
    return () => {
      pendingUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    setAutoCoordsHint('');
    setDraftRestoredAt(null);
    setDraftLastSavedAt(null);
    justSavedRef.current = false;
    try {
      const [areasData, categoriesData, tagsData] = await Promise.all([
        fetchAreas(),
        fetchCategories(),
        fetchTags(),
      ]);
      setAreas(areasData);
      setCategories(categoriesData);
      setTags(tagsData);

      let baselineForm: PlaceFormState = INITIAL_FORM;

      if (placeId) {
        const detail = await fetchAdminPlaceDetail(placeId);
        baselineForm = {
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
          min_price: vndToKString(detail.min_price),
          max_price: vndToKString(detail.max_price),
          price_unit: detail.price_unit || 'đồng/người',
          price_note: detail.price_note,
          capacity_note: detail.capacity_note ?? '',
          is_featured: Boolean(detail.is_featured),
          status: detail.status,
          category_ids: detail.category_ids,
          tag_ids: detail.tag_ids,
        };
        setImages(detail.images);
        setVideos(detail.videos);

        // Restore flash success message after brand-new place creation redirect
        try {
          const rawFlash = window.sessionStorage.getItem(FLASH_FEEDBACK_KEY);
          if (rawFlash) {
            window.sessionStorage.removeItem(FLASH_FEEDBACK_KEY);
            const parsed = JSON.parse(rawFlash) as { type: 'success' | 'error'; message: string };
            if (parsed?.message) {
              setFeedback(parsed);
            }
          }
        } catch {
          // Ignore storage read error
        }
      } else {
        setImages([]);
        setVideos([]);
        setShowAdvanced(false);
      }

      baselineFormRef.current = baselineForm;
      const cleanBaselineSnapshot = serializeEditorSnapshot(baselineForm, '', '');
      baselineSnapshotRef.current = cleanBaselineSnapshot;

      const existingDraft = readPlaceDraft(draftStorageKey, baselineForm);
      if (existingDraft) {
        const draftSnapshot = serializeEditorSnapshot(
          existingDraft.form,
          existingDraft.quickTikTokUrl,
          existingDraft.quickTikTokTitle
        );
        if (draftSnapshot !== cleanBaselineSnapshot) {
          setForm(existingDraft.form);
          setQuickTikTokUrl(existingDraft.quickTikTokUrl);
          setQuickTikTokTitle(existingDraft.quickTikTokTitle);
          setDraftRestoredAt(existingDraft.savedAt);
          setDraftLastSavedAt(existingDraft.savedAt);
        } else {
          clearPlaceDraft(draftStorageKey);
          setForm(baselineForm);
          setQuickTikTokUrl('');
          setQuickTikTokTitle('');
        }
      } else {
        setForm(baselineForm);
        setQuickTikTokUrl('');
        setQuickTikTokTitle('');
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Không thể tải dữ liệu địa điểm.');
    } finally {
      setLoading(false);
    }
  }, [placeId, draftStorageKey]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const currentSnapshot = useMemo(
    () => serializeEditorSnapshot(form, quickTikTokUrl, quickTikTokTitle),
    [form, quickTikTokUrl, quickTikTokTitle]
  );

  const hasFormChanges =
    !loading &&
    !loadError &&
    Boolean(baselineSnapshotRef.current) &&
    currentSnapshot !== baselineSnapshotRef.current;

  const hasUnsavedChanges = hasFormChanges || (!loading && !loadError && pendingImages.length > 0);

  // Auto-save form draft to localStorage while editing (survives F5, tab discard, accidental close)
  useEffect(() => {
    if (loading || loadError || !canEdit || !baselineSnapshotRef.current || justSavedRef.current) {
      return;
    }

    if (!hasFormChanges) {
      clearPlaceDraft(draftStorageKey);
      setDraftLastSavedAt(null);
      return;
    }

    const timer = window.setTimeout(() => {
      const savedAt = Date.now();
      writePlaceDraft(draftStorageKey, {
        form,
        quickTikTokUrl,
        quickTikTokTitle,
        savedAt,
      });
      setDraftLastSavedAt(savedAt);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [
    loading,
    loadError,
    canEdit,
    hasFormChanges,
    draftStorageKey,
    form,
    quickTikTokUrl,
    quickTikTokTitle,
  ]);

  // Flush latest draft immediately on pagehide & warn before closing/reloading tab with unsaved work
  useEffect(() => {
    if (!hasUnsavedChanges || justSavedRef.current) return;

    const handlePageHide = () => {
      if (hasFormChanges && canEdit && !justSavedRef.current) {
        writePlaceDraft(draftStorageKey, {
          form,
          quickTikTokUrl,
          quickTikTokTitle,
          savedAt: Date.now(),
        });
      }
    };

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (justSavedRef.current) return;
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [
    hasUnsavedChanges,
    hasFormChanges,
    canEdit,
    draftStorageKey,
    form,
    quickTikTokUrl,
    quickTikTokTitle,
  ]);

  const handleDiscardDraft = () => {
    clearPlaceDraft(draftStorageKey);
    setForm(baselineFormRef.current);
    setQuickTikTokUrl('');
    setQuickTikTokTitle('');
    setAutoCoordsHint('');
    setDraftRestoredAt(null);
    setDraftLastSavedAt(null);
  };

  const handleNameChange = (value: string) => {
    setForm((prev) => ({
      ...prev,
      name: value,
      slug: prev.slugTouched ? prev.slug : slugifyVietnamese(value),
    }));
  };

  const handleMapsUrlChange = (value: string) => {
    const parsedCoords = extractCoordsFromGoogleMapsUrl(value);
    setForm((prev) => ({
      ...prev,
      google_maps_url: value,
      ...(parsedCoords ? { latitude: parsedCoords.lat, longitude: parsedCoords.lng } : {}),
    }));
    if (parsedCoords) {
      setAutoCoordsHint(`Đã tự nhận tọa độ: ${parsedCoords.lat}, ${parsedCoords.lng}`);
    } else if (!value.trim()) {
      setAutoCoordsHint('');
    }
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

  const handleFilesArray = useCallback(
    async (rawFiles: File[], sourceLabel?: string) => {
      if (!canEdit || rawFiles.length === 0) return;

      for (const f of rawFiles) {
        const check = validateImageFile(f);
        if (!check.ok) {
          setFeedback({ type: 'error', message: check.error });
          return;
        }
      }

      setFeedback(null);
      const files = await Promise.all(rawFiles.map((f) => compressImageToWebp(f)));

      if (placeId) {
        setUploadingImages(true);
        try {
          const hasThumb = images.some((img) => img.is_thumbnail);
          const startOrder =
            images.reduce((max, img) => Math.max(max, img.display_order), -1) + 1;
          const { uploaded } = await uploadPlaceImages(placeId, files, startOrder, hasThumb);
          setImages((prev) => [...prev, ...uploaded]);
          setFeedback({
            type: 'success',
            message: `${sourceLabel ? `${sourceLabel}: ` : ''}Đã nén WebP & tải lên ${uploaded.length} ảnh vào kho ảnh.`,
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
        if (sourceLabel) {
          setFeedback({
            type: 'success',
            message: `${sourceLabel}: Đã nén nhẹ & thêm ${queued.length} ảnh vào hàng chờ (sẽ tự lưu khi bấm Xuất bản).`,
          });
        }
      }
    },
    [canEdit, placeId, images]
  );

  const handleFilesChosen = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    await handleFilesArray(Array.from(fileList));
  };

  // Global Ctrl+V clipboard image paste (works from Copy Image / Win+Shift+S / Cmd+Shift+4)
  useEffect(() => {
    if (!canEdit) return;
    const onWindowPaste = (e: ClipboardEvent) => {
      const pastedImages = extractImagesFromClipboard(e.clipboardData);
      if (pastedImages.length === 0) return;
      e.preventDefault();
      void handleFilesArray(pastedImages, 'Dán ảnh từ Clipboard (Ctrl+V)');
    };
    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
  }, [canEdit, handleFilesArray]);

  const handleImportImageFromUrl = async () => {
    if (!canEdit || importingImageUrl || !pasteImageUrl.trim()) return;
    const accessToken = session?.access_token;
    if (!accessToken) {
      setFeedback({ type: 'error', message: 'Phiên đăng nhập Admin đã hết hạn. Vui lòng tải lại trang.' });
      return;
    }
    setImportingImageUrl(true);
    setFeedback(null);
    try {
      const file = await fetchRemoteImageAsFile(pasteImageUrl.trim(), accessToken);
      await handleFilesArray([file], 'Tải ảnh từ URL');
      setPasteImageUrl('');
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể tải ảnh từ URL này.',
      });
    } finally {
      setImportingImageUrl(false);
    }
  };

  const handleAutoSuggestTaxonomy = () => {
    const combinedText = [form.name, form.short_description, form.address, form.description].join(' ');
    if (!combinedText.trim()) {
      setFeedback({ type: 'error', message: 'Hãy nhập Tên địa điểm hoặc Mô tả ngắn trước khi gợi ý tự động.' });
      return;
    }
    const intent = extractIntentFromTitle(combinedText, areas, categories, tags);
    const matchedCatIds = new Set<string>(form.category_ids);
    const matchedTagIds = new Set<string>(form.tag_ids);
    let suggestedAreaId = form.area_id;

    if (!suggestedAreaId && intent.detectedAreaSlugs.length > 0) {
      const areaMatch = areas.find((a) => intent.detectedAreaSlugs.includes(a.slug));
      if (areaMatch) suggestedAreaId = areaMatch.id;
    }

    const wantedCatSlugs = new Set([...intent.detectedParentSlugs, ...intent.detectedSubSlugs]);
    for (const cat of categories) {
      if (wantedCatSlugs.has(cat.slug)) {
        matchedCatIds.add(cat.id);
        if (cat.parent_id) matchedCatIds.add(cat.parent_id);
      }
    }
    for (const tag of tags) {
      if (intent.detectedTagSlugs.includes(tag.slug)) {
        matchedTagIds.add(tag.id);
      }
    }

    setForm((prev) => ({
      ...prev,
      area_id: suggestedAreaId,
      category_ids: Array.from(matchedCatIds),
      tag_ids: Array.from(matchedTagIds),
    }));

    const summaryParts: string[] = [];
    if (intent.detectedAreaNames.length > 0) summaryParts.push(`Khu vực: ${intent.detectedAreaNames.join(', ')}`);
    if (intent.detectedCategoryNames.length > 0) summaryParts.push(`Danh mục: ${intent.detectedCategoryNames.join(', ')}`);
    if (intent.detectedTagSlugs.length > 0) summaryParts.push(`+${intent.detectedTagSlugs.length} tag`);

    setAutoSuggestHint(
      summaryParts.length > 0
        ? `Đã tự động gợi ý: ${summaryParts.join(' · ')}`
        : 'Chưa nhận diện thêm từ khóa mới từ tên/mô tả.'
    );
  };

  const categoryTree = useMemo(() => buildCategoryTree(categories), [categories]);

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
      setImages((prev) => prev.map((row) => ({ ...row, is_thumbnail: row.id === img.id })));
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

  const handleAddQuickTikTokNow = async () => {
    if (!canEdit || !placeId || addingTikTok) return;
    const trimmedUrl = quickTikTokUrl.trim();
    if (!trimmedUrl) return;

    const parsed = parseTikTokUrl(trimmedUrl);
    if (!parsed.valid) {
      setFeedback({ type: 'error', message: parsed.error || 'Link TikTok không hợp lệ.' });
      return;
    }

    setAddingTikTok(true);
    setFeedback(null);
    try {
      const savedVideo = await saveAdminVideo({
        place_id: placeId,
        title: quickTikTokTitle.trim() || `Review ${form.name.trim() || 'địa điểm'}`,
        source_type: 'tiktok',
        tiktok_url: trimmedUrl,
        aspect_ratio: 'portrait',
        description: '',
        display_order: videos.length,
        status: 'published',
        actorUserId: session?.user?.id ?? null,
      });
      setVideos((prev) => [...prev, savedVideo]);
      setQuickTikTokUrl('');
      setQuickTikTokTitle('');
      setFeedback({
        type: 'success',
        message: `Đã gắn video TikTok "${savedVideo.title}" và xuất bản ngay.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Không thể gắn video TikTok.',
      });
    } finally {
      setAddingTikTok(false);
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

    const minPrice = kStringToVnd(form.min_price);
    const maxPrice = kStringToVnd(form.max_price);
    if (maxPrice < minPrice) {
      setFeedback({
        type: 'error',
        message: 'Giá tối đa không được nhỏ hơn giá tối thiểu.',
      });
      return;
    }

    const pendingTikTok = quickTikTokUrl.trim();
    if (pendingTikTok) {
      const tikTokCheck = parseTikTokUrl(pendingTikTok);
      if (!tikTokCheck.valid) {
        setFeedback({
          type: 'error',
          message: tikTokCheck.error || 'Link TikTok không hợp lệ. Hãy kiểm tra lại.',
        });
        return;
      }
    }

    const targetStatus = overrideStatus ?? form.status;

    setSaving(true);
    try {
      const saved = await saveAdminPlace({
        id: placeId ?? null,
        name: form.name,
        slug: form.slug || slugifyVietnamese(form.name),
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
        price_range: inferPriceRangeFromVnd(minPrice, maxPrice),
        capacity_note: form.capacity_note,
        is_featured: form.is_featured,
        extra_search_terms: [
          ...categories.filter((c) => form.category_ids.includes(c.id)).map((c) => c.name),
          ...tags.filter((t) => form.tag_ids.includes(t.id)).map((t) => t.name),
        ],
        status: targetStatus,
        category_ids: form.category_ids,
        tag_ids: form.tag_ids,
        actorUserId: session?.user?.id ?? null,
      });

      const savedFormState: PlaceFormState = {
        ...form,
        status: saved.status,
        slug: saved.slug,
        slugTouched: true,
      };
      setForm(savedFormState);

      const summaryNotes: string[] = [];
      let hadPartialError = '';

      // Upload queued images when creating a brand new place
      if (!placeId && pendingImages.length > 0) {
        const filesToUpload = pendingImages.map((p) => p.file);
        try {
          const { uploaded } = await uploadPlaceImages(saved.id, filesToUpload, 0, false);
          pendingImages.forEach((p) => URL.revokeObjectURL(p.previewUrl));
          setPendingImages([]);
          summaryNotes.push(`tải ${uploaded.length} ảnh`);
        } catch (uploadErr) {
          hadPartialError = `lỗi tải ảnh: ${
            uploadErr instanceof Error ? uploadErr.message : 'Lỗi Storage'
          }`;
        }
      }

      // Attach quick TikTok link if provided
      let remainingTikTokUrl = quickTikTokUrl;
      let remainingTikTokTitle = quickTikTokTitle;
      if (pendingTikTok) {
        try {
          const savedVideo = await saveAdminVideo({
            place_id: saved.id,
            title: quickTikTokTitle.trim() || `Review ${saved.name}`,
            source_type: 'tiktok',
            tiktok_url: pendingTikTok,
            aspect_ratio: 'portrait',
            description: '',
            display_order: videos.length,
            status: saved.status === 'published' ? 'published' : 'draft',
            actorUserId: session?.user?.id ?? null,
          });
          setVideos((prev) => [...prev, savedVideo]);
          setQuickTikTokUrl('');
          setQuickTikTokTitle('');
          remainingTikTokUrl = '';
          remainingTikTokTitle = '';
          summaryNotes.push('gắn video TikTok');
        } catch (vidErr) {
          const vidMsg = vidErr instanceof Error ? vidErr.message : 'Lỗi lưu video';
          hadPartialError = hadPartialError ? `${hadPartialError}; ${vidMsg}` : vidMsg;
        }
      }

      // Clear local draft & refresh clean baseline after successful save
      clearPlaceDraft(draftStorageKey);
      setDraftRestoredAt(null);
      setDraftLastSavedAt(null);
      baselineFormRef.current = savedFormState;
      baselineSnapshotRef.current = serializeEditorSnapshot(
        savedFormState,
        remainingTikTokUrl,
        remainingTikTokTitle
      );

      const extras = summaryNotes.length > 0 ? ` (${summaryNotes.join(' + ')})` : '';
      const finalFeedback: { type: 'success' | 'error'; message: string } = hadPartialError
        ? {
            type: 'error',
            message: `Đã lưu "${saved.name}" (${PUBLISH_STATUS_LABELS[saved.status]}), nhưng ${hadPartialError}.`,
          }
        : {
            type: 'success',
            message: `Đã lưu địa điểm "${saved.name}" — ${PUBLISH_STATUS_LABELS[saved.status]}${extras}.`,
          };

      if (!placeId) {
        justSavedRef.current = true;
        try {
          window.sessionStorage.setItem(FLASH_FEEDBACK_KEY, JSON.stringify(finalFeedback));
        } catch {
          // Ignore storage error
        }
        navigateTo(`/admin/places/${encodeURIComponent(saved.id)}`, true);
      } else {
        setFeedback(finalFeedback);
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

  const missingFilterHint = !form.area_id || form.category_ids.length === 0;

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
            {(!isEditing || form.status !== 'draft') && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void submitForm('draft')}
                className="h-10 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                Lưu nháp
              </button>
            )}

            {isEditing && form.status !== 'published' ? (
              <>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>Lưu thay đổi</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void submitForm('published')}
                  className="h-10 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Xuất bản ngay</span>
                </button>
              </>
            ) : (
              <button
                type="submit"
                disabled={saving}
                className="h-10 px-5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>{isEditing ? 'Lưu & cập nhật' : 'Xuất bản ngay'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {draftRestoredAt && (
        <div
          role="status"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-2.5 text-xs sm:text-sm text-amber-900"
        >
          <div className="flex items-start sm:items-center gap-2 min-w-0">
            <History className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              Đã tự động khôi phục bản nháp chưa lưu ({formatDraftSavedTime(draftRestoredAt)}).
              {!isEditing && ' Nếu bạn từng chọn ảnh từ máy, hãy chọn lại ảnh trước khi xuất bản.'}
            </span>
          </div>
          <button
            type="button"
            onClick={handleDiscardDraft}
            className="h-8 px-3 rounded-lg border border-amber-300 bg-white hover:bg-amber-100/70 text-amber-900 text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap shrink-0 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Xóa nháp</span>
          </button>
        </div>
      )}

      {!draftRestoredAt && draftLastSavedAt && hasFormChanges && (
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 px-1">
          <span>
            Đã tự động lưu nháp trên trình duyệt lúc {formatDraftSavedTime(draftLastSavedAt)}
          </span>
          <button
            type="button"
            onClick={handleDiscardDraft}
            className="text-slate-500 hover:text-red-600 font-medium underline underline-offset-2 transition-colors"
          >
            Xóa nháp
          </button>
        </div>
      )}

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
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
        <div className="lg:col-span-2 space-y-5">
          {/* Core Info — Fast Publishing */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">Thông tin địa điểm</h2>
              <span className="text-[11px] text-slate-500">
                Chỉ cần điền các mục cơ bản là xuất bản được ngay
              </span>
            </div>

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
                onChange={(e) => handleMapsUrlChange(e.target.value)}
                placeholder="Dán link Google Maps (tự động lấy tọa độ nếu có)"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
              />
              {autoCoordsHint && (
                <p className="mt-1.5 text-xs font-medium text-emerald-700 inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>{autoCoordsHint}</span>
                </p>
              )}
            </div>

            <div>
              <label htmlFor="place-short" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Mô tả ngắn (hiện ngay trên thẻ quẹt)
              </label>
              <input
                id="place-short"
                type="text"
                disabled={!canEdit}
                value={form.short_description}
                onChange={(e) => setForm((prev) => ({ ...prev, short_description: e.target.value }))}
                placeholder="1–2 câu nổi bật về không gian, món ngon hoặc điểm thu hút..."
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
              />
            </div>
          </section>

          {/* Multi-Image Storage Upload & Gallery */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Thư viện hình ảnh</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  <strong>Ctrl + V</strong> dán thẳng ảnh đã Copy / chụp màn hình (tự nén WebP, không cần tải về máy), kéo thả file hoặc dán link URL bên dưới.
                </p>
              </div>
              <span className="font-mono tabular-nums text-xs text-slate-500">
                {images.length + pendingImages.length} ảnh
              </span>
            </div>

            {canEdit && (
              <div className="space-y-3">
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
                      <div className="inline-flex items-center gap-1.5 text-slate-400">
                        <Clipboard className="w-5 h-5 text-orange-500" />
                        <Upload className="w-5 h-5" />
                      </div>
                    )}
                    <p className="text-sm font-medium text-slate-700">
                      {uploadingImages
                        ? 'Đang nén WebP & tải hình ảnh lên Supabase Storage...'
                        : 'Bấm Ctrl+V để dán ảnh trực tiếp, hoặc kéo thả / chọn từ máy'}
                    </p>
                  <button
                    type="button"
                    disabled={uploadingImages}
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-1 h-9 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 disabled:opacity-50"
                  >
                    Chọn hình ảnh từ máy
                  </button>
                  </div>
                </div>

                {/* Paste Image URL -> Mirror to Supabase Storage */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                  <div className="relative flex-1">
                    <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="url"
                      disabled={importingImageUrl || uploadingImages}
                      value={pasteImageUrl}
                      onChange={(e) => setPasteImageUrl(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleImportImageFromUrl();
                        }
                      }}
                      placeholder="Hoặc dán link URL ảnh (Google Maps, web quán...) để tự lưu về kho ảnh"
                      className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-100"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={importingImageUrl || uploadingImages || !pasteImageUrl.trim()}
                    onClick={() => void handleImportImageFromUrl()}
                    className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 transition-colors"
                  >
                    {importingImageUrl ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImageIcon className="w-3.5 h-3.5" />
                    )}
                    <span>Tải & Lưu về kho ảnh</span>
                  </button>
                </div>
              </div>
            )}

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

            {pendingImages.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-600">
                  Ảnh chờ tải lên ngay khi lưu địa điểm mới (ảnh đầu tiên sẽ tự làm ảnh bìa):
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
              <div className="py-5 text-center text-xs text-slate-500 flex flex-col items-center gap-1.5">
                <ImageIcon className="w-5 h-5 text-slate-300" />
                <span>Chưa có hình ảnh nào cho địa điểm này.</span>
              </div>
            )}
          </section>

          {/* Quick TikTok Review Section (Works on both Create and Edit!) */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Video Review TikTok (tùy chọn)</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Dán nhanh link TikTok review quán để hiện ngay trong chế độ xem Video của thẻ quẹt.
                </p>
              </div>
              {isEditing && (
                <button
                  type="button"
                  onClick={() => navigateTo('/admin/videos')}
                  className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Quản lý Video</span>
                </button>
              )}
            </div>

            {canEdit && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <div className="sm:col-span-7">
                  <label htmlFor="quick-tiktok-url" className="block text-xs font-semibold text-slate-700 mb-1">
                    Link video TikTok
                  </label>
                  <input
                    id="quick-tiktok-url"
                    type="url"
                    disabled={saving || addingTikTok}
                    value={quickTikTokUrl}
                    onChange={(e) => setQuickTikTokUrl(e.target.value)}
                    placeholder="https://www.tiktok.com/@user/video/..."
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
                  />
                </div>
                <div className={isEditing ? 'sm:col-span-3' : 'sm:col-span-5'}>
                  <label htmlFor="quick-tiktok-title" className="block text-xs font-semibold text-slate-700 mb-1">
                    Tiêu đề ngắn (tùy chọn)
                  </label>
                  <input
                    id="quick-tiktok-title"
                    type="text"
                    disabled={saving || addingTikTok}
                    value={quickTikTokTitle}
                    onChange={(e) => setQuickTikTokTitle(e.target.value)}
                    placeholder="VD: Review món nổi bật"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
                  />
                </div>
                {isEditing && (
                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      disabled={addingTikTok || !quickTikTokUrl.trim()}
                      onClick={() => void handleAddQuickTikTokNow()}
                      className="w-full h-10 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-50 whitespace-nowrap"
                    >
                      {addingTikTok ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      <span>Gắn ngay</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {videos.length > 0 && (
              <ul className="divide-y divide-slate-100 text-sm border-t border-slate-100 pt-2">
                {videos.map((v) => (
                  <li key={v.id} className="py-2 flex items-center justify-between gap-3">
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

          {/* Collapsible Advanced Options */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAdvanced((prev) => !prev)}
              aria-expanded={showAdvanced}
              className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors"
            >
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Tùy chọn nâng cao (không bắt buộc)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Slug URL, tọa độ GPS, mô tả chi tiết, đơn vị giá, ghi chú giá và Tags nổi bật.
                </p>
              </div>
              {showAdvanced ? (
                <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
              )}
            </button>

            {showAdvanced && (
              <div className="px-5 sm:px-6 pb-6 pt-2 border-t border-slate-100 space-y-4">
                <div>
                  <label htmlFor="place-slug" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Slug URL (tự động tạo từ tên địa điểm)
                  </label>
                  <input
                    id="place-slug"
                    type="text"
                    disabled={!canEdit}
                    value={form.slug}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, slug: e.target.value, slugTouched: true }))
                    }
                    placeholder="ca-phe-san-vuon-la-xanh"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 font-mono text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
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

                <div>
                  <label htmlFor="place-desc" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Mô tả chi tiết
                  </label>
                  <textarea
                    id="place-desc"
                    rows={3}
                    disabled={!canEdit}
                    value={form.description}
                    onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                    placeholder="Giờ mở cửa, chỗ gửi xe, lưu ý cho nhóm đông..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                      placeholder="đồng/người, đồng/giờ..."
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
              </div>
            )}
          </section>
        </div>

        {/* Right Sidebar Column (1/3) */}
        <div className="space-y-5">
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
              <option value="published">Đã xuất bản (hiện ngay trên User Web App)</option>
              <option value="draft">Nháp (chỉ Admin thấy)</option>
              <option value="archived">Lưu trữ (ẩn khỏi User Web App)</option>
            </select>
            <p className="text-xs text-slate-500 leading-relaxed">
              Địa điểm ở trạng thái <strong>Đã xuất bản</strong> sẽ tự động đồng bộ sang mọi tài
              khoản User khi tạo phòng mới hoặc tìm chế độ Solo.
            </p>
          </section>

          {/* Area & Categories */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">Phân loại hiển thị</h2>
              {canEdit && (
                <button
                  type="button"
                  onClick={handleAutoSuggestTaxonomy}
                  className="h-8 px-2.5 rounded-lg border border-orange-200 bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Gợi ý tự động</span>
                </button>
              )}
            </div>

            {autoSuggestHint && (
              <p className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                {autoSuggestHint}
              </p>
            )}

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
                Danh mục 2 tầng (Chọn nhóm chính & món/hoạt động cụ thể)
              </span>
              {(isCategoryMigration003Missing() || (categories.length > 0 && categoryTree.every((node) => node.children.length === 0))) && (
                <div className="mb-2.5">
                  <AdminTaxonomyMigrationBanner
                    schemaMissing={isCategoryMigration003Missing()}
                    onReload={() => {
                      void fetchCategories().then((rows) => setCategories(rows));
                    }}
                  />
                </div>
              )}
              {categories.length === 0 ? (
                <p className="text-xs text-slate-400">Chưa có danh mục nào.</p>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                  {categoryTree.map(({ parent, children }) => {
                    const parentSelected = form.category_ids.includes(parent.id);
                    return (
                      <div key={parent.id} className="rounded-xl border border-slate-200/90 p-2.5 bg-slate-50/50 space-y-2">
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => toggleSelection('category_ids', parent.id)}
                          className={`h-8 px-2.5 rounded-lg border text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-60 ${
                            parentSelected
                              ? 'border-orange-600 bg-orange-600 text-white'
                              : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                          }`}
                        >
                          {parent.name}
                        </button>
                        {children.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pl-1">
                            {children.map((sub) => {
                              const subSelected = form.category_ids.includes(sub.id);
                              return (
                                <button
                                  key={sub.id}
                                  type="button"
                                  disabled={!canEdit}
                                  onClick={() => {
                                    if (!canEdit) return;
                                    setForm((prev) => {
                                      const exists = prev.category_ids.includes(sub.id);
                                      const next = exists
                                        ? prev.category_ids.filter((id) => id !== sub.id)
                                        : Array.from(new Set([...prev.category_ids, parent.id, sub.id]));
                                      return { ...prev, category_ids: next };
                                    });
                                  }}
                                  className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap disabled:opacity-60 ${
                                    subSelected
                                      ? 'border-orange-500 bg-orange-50 text-orange-700 font-semibold'
                                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                  }`}
                                >
                                  {sub.name}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label htmlFor="place-capacity" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Ghi chú sức chứa (tùy chọn)
              </label>
              <input
                id="place-capacity"
                type="text"
                disabled={!canEdit}
                value={form.capacity_note}
                onChange={(e) => setForm((prev) => ({ ...prev, capacity_note: e.target.value }))}
                placeholder="VD: Bàn dài 15–25 người, nên đặt trước"
                className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
              />
            </div>

            <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 cursor-pointer">
              <div>
                <span className="block text-xs font-semibold text-slate-800">Đánh dấu Nổi bật (Featured)</span>
                <span className="block text-[11px] text-slate-500">Ưu tiên hiển thị đầu danh sách khi cùng nhóm</span>
              </div>
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={form.is_featured}
                onChange={(e) => setForm((prev) => ({ ...prev, is_featured: e.target.checked }))}
                className="w-4 h-4 accent-orange-600 rounded"
              />
            </label>

            {missingFilterHint && (
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2 leading-relaxed">
                Gợi ý: Nên chọn đủ <strong>Khu vực</strong> và ít nhất 1 <strong>Danh mục</strong>{' '}
                để địa điểm xuất hiện chính xác khi người dùng tạo phòng.
              </p>
            )}
          </section>

          {/* Pricing — Easy "k" (thousand VNĐ) input + 1-tap Presets */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Chi phí dự kiến</h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Nhập số nghìn đồng (VD: gõ <strong>150</strong> = 150.000 ₫) hoặc bấm chọn nhanh.
              </p>
            </div>

            {/* 1-tap Presets */}
            <div className="flex flex-wrap gap-1.5">
              {PRICE_PRESETS_K.map((preset) => {
                const isSelected =
                  kStringToVnd(form.min_price) === preset.minK * 1000 &&
                  kStringToVnd(form.max_price) === preset.maxK * 1000;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={!canEdit}
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        min_price: String(preset.minK),
                        max_price: String(preset.maxK),
                      }))
                    }
                    className={`h-8 px-2.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                      isSelected
                        ? 'border-orange-600 bg-orange-50 text-orange-700'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-orange-50 hover:border-orange-200 hover:text-orange-700'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="place-min-price" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Giá từ
                </label>
                <div className="relative">
                  <input
                    id="place-min-price"
                    type="number"
                    min={0}
                    step={5}
                    disabled={!canEdit}
                    value={form.min_price}
                    onChange={(e) => setForm((prev) => ({ ...prev, min_price: e.target.value }))}
                    placeholder="50"
                    className="w-full h-11 pl-3 pr-14 rounded-xl border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-semibold text-slate-400 pointer-events-none">
                    .000 ₫
                  </span>
                </div>
              </div>

              <div>
                <label htmlFor="place-max-price" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Đến
                </label>
                <div className="relative">
                  <input
                    id="place-max-price"
                    type="number"
                    min={0}
                    step={5}
                    disabled={!canEdit}
                    value={form.max_price}
                    onChange={(e) => setForm((prev) => ({ ...prev, max_price: e.target.value }))}
                    placeholder="250"
                    className="w-full h-11 pl-3 pr-14 rounded-xl border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:border-orange-500 disabled:bg-slate-50"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono font-semibold text-slate-400 pointer-events-none">
                    .000 ₫
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2 text-xs font-mono font-semibold text-slate-700 tabular-nums">
              {formatPreviewVndRange(form.min_price, form.max_price)}
            </div>
          </section>
        </div>
      </div>
    </form>
  );
}
