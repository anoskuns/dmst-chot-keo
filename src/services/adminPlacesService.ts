import {
  buildSafeStoragePath,
  PLACE_IMAGES_BUCKET,
  PLACE_VIDEOS_BUCKET,
  validateImageFile,
} from '../lib/mediaValidation';
import {
  formatSupabaseError,
  isSafeHttpUrl,
  requireSupabaseClient,
  slugifyVietnamese,
} from '../lib/supabase';
import { buildPlaceSearchKeywords, inferPriceRangeFromVnd } from '../constants/placeTaxonomy';
import { invalidatePublicCatalogCache } from './publicCatalogService';
import {
  AdminPlaceDetail,
  AdminPlaceWithRelations,
  PlaceImageRow,
  PlaceRow,
  PlaceVideoRow,
  PublishStatus,
} from '../types/admin';

const PLACE_COLUMNS_LEGACY =
  'id, name, slug, short_description, description, address, area_id, latitude, longitude, google_maps_url, min_price, max_price, price_unit, price_note, thumbnail_url, status, created_by, updated_by, created_at, updated_at';
const PLACE_COLUMNS_EXTENDED =
  `${PLACE_COLUMNS_LEGACY}, price_range, capacity_note, is_featured, search_keywords`;

interface RawPlaceListRow extends PlaceRow {
  areas: { name: string } | { name: string }[] | null;
  place_categories: { category_id: string }[] | null;
  place_tags: { tag_id: string }[] | null;
  place_images: { id: string }[] | null;
  place_videos: { id: string }[] | null;
}

export async function fetchAdminPlaces(): Promise<AdminPlaceWithRelations[]> {
  const supabase = requireSupabaseClient();
  let { data, error } = await supabase
    .from('places')
    .select(
      `${PLACE_COLUMNS_EXTENDED}, areas(name), place_categories(category_id), place_tags(tag_id), place_images(id), place_videos(id)`
    )
    .order('updated_at', { ascending: false });

  if (error) {
    const legacy = await supabase
      .from('places')
      .select(
        `${PLACE_COLUMNS_LEGACY}, areas(name), place_categories(category_id), place_tags(tag_id), place_images(id), place_videos(id)`
      )
      .order('updated_at', { ascending: false });
    data = legacy.data as typeof data;
    error = legacy.error;
  }

  if (error) {
    throw new Error(formatSupabaseError(error, 'Không thể tải danh sách địa điểm.'));
  }

  return ((data ?? []) as unknown as RawPlaceListRow[]).map((row) => {
    const areaObj = Array.isArray(row.areas) ? row.areas[0] : row.areas;
    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      short_description: row.short_description,
      description: row.description,
      address: row.address,
      area_id: row.area_id,
      latitude: row.latitude,
      longitude: row.longitude,
      google_maps_url: row.google_maps_url,
      min_price: Number(row.min_price) || 0,
      max_price: Number(row.max_price) || 0,
      price_unit: row.price_unit,
      price_note: row.price_note,
      price_range: row.price_range ?? '',
      capacity_note: row.capacity_note ?? '',
      is_featured: Boolean(row.is_featured),
      search_keywords: row.search_keywords ?? '',
      thumbnail_url: row.thumbnail_url,
      status: row.status,
      created_by: row.created_by,
      updated_by: row.updated_by,
      created_at: row.created_at,
      updated_at: row.updated_at,
      area_name: areaObj?.name ?? '',
      category_ids: (row.place_categories ?? []).map((c) => c.category_id),
      tag_ids: (row.place_tags ?? []).map((t) => t.tag_id),
      images_count: (row.place_images ?? []).length,
      videos_count: (row.place_videos ?? []).length,
    };
  });
}

export async function fetchAdminPlaceDetail(placeId: string): Promise<AdminPlaceDetail> {
  const supabase = requireSupabaseClient();

  const [placeResExt, catRes, tagRes, imgRes, vidRes] = await Promise.all([
    supabase.from('places').select(PLACE_COLUMNS_EXTENDED).eq('id', placeId).single(),
    supabase.from('place_categories').select('category_id').eq('place_id', placeId),
    supabase.from('place_tags').select('tag_id').eq('place_id', placeId),
    supabase
      .from('place_images')
      .select('id, place_id, image_url, storage_path, is_thumbnail, display_order, created_at')
      .eq('place_id', placeId)
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase
      .from('place_videos')
      .select(
        'id, place_id, title, source_type, source_url, embed_url, storage_path, thumbnail_url, aspect_ratio, description, display_order, status, created_by, created_at, updated_at'
      )
      .eq('place_id', placeId)
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: false }),
  ]);

  let placeRes = placeResExt;
  if (placeRes.error) {
    placeRes = (await supabase
      .from('places')
      .select(PLACE_COLUMNS_LEGACY)
      .eq('id', placeId)
      .single()) as typeof placeResExt;
  }

  if (placeRes.error) {
    throw new Error(formatSupabaseError(placeRes.error, 'Không tìm thấy địa điểm này.'));
  }
  if (catRes.error) {
    throw new Error(formatSupabaseError(catRes.error, 'Không thể tải danh mục của địa điểm.'));
  }
  if (tagRes.error) {
    throw new Error(formatSupabaseError(tagRes.error, 'Không thể tải tags của địa điểm.'));
  }
  if (imgRes.error) {
    throw new Error(formatSupabaseError(imgRes.error, 'Không thể tải hình ảnh của địa điểm.'));
  }
  if (vidRes.error) {
    throw new Error(formatSupabaseError(vidRes.error, 'Không thể tải video của địa điểm.'));
  }

  const place = placeRes.data as PlaceRow;
  return {
    ...place,
    min_price: Number(place.min_price) || 0,
    max_price: Number(place.max_price) || 0,
    category_ids: (catRes.data ?? []).map((row) => row.category_id as string),
    tag_ids: (tagRes.data ?? []).map((row) => row.tag_id as string),
    images: (imgRes.data ?? []) as PlaceImageRow[],
    videos: (vidRes.data ?? []) as PlaceVideoRow[],
  };
}

export interface SavePlaceInput {
  id?: string | null;
  name: string;
  slug?: string;
  short_description: string;
  description: string;
  address: string;
  area_id: string | null;
  latitude: number | null;
  longitude: number | null;
  google_maps_url: string;
  min_price: number;
  max_price: number;
  price_unit: string;
  price_note: string;
  price_range?: string;
  capacity_note?: string;
  is_featured?: boolean;
  extra_search_terms?: string[];
  thumbnail_url?: string;
  status: PublishStatus;
  category_ids: string[];
  tag_ids: string[];
  actorUserId: string | null;
}

export async function saveAdminPlace(input: SavePlaceInput): Promise<PlaceRow> {
  const supabase = requireSupabaseClient();

  const cleanName = input.name.trim();
  const cleanSlug = slugifyVietnamese(input.slug?.trim() || cleanName);
  if (!cleanName || !cleanSlug) {
    throw new Error('Tên địa điểm và slug không được để trống.');
  }

  const mapsUrl = input.google_maps_url.trim();
  if (mapsUrl && !isSafeHttpUrl(mapsUrl)) {
    throw new Error('Link Google Maps phải bắt đầu bằng https:// hoặc http://.');
  }

  const thumbUrl = (input.thumbnail_url ?? '').trim();
  if (thumbUrl && !isSafeHttpUrl(thumbUrl)) {
    throw new Error('URL ảnh đại diện phải bắt đầu bằng https:// hoặc http://.');
  }

  const minPrice = Math.max(0, Math.round(Number(input.min_price) || 0));
  const maxPrice = Math.max(0, Math.round(Number(input.max_price) || 0));
  if (maxPrice < minPrice) {
    throw new Error('Giá tối đa không được nhỏ hơn giá tối thiểu.');
  }

  if (input.latitude !== null && (input.latitude < -90 || input.latitude > 90)) {
    throw new Error('Vĩ độ (Latitude) phải nằm trong khoảng -90 đến 90.');
  }
  if (input.longitude !== null && (input.longitude < -180 || input.longitude > 180)) {
    throw new Error('Kinh độ (Longitude) phải nằm trong khoảng -180 đến 180.');
  }

  const basePayload = {
    name: cleanName,
    slug: cleanSlug,
    short_description: input.short_description.trim(),
    description: input.description.trim(),
    address: input.address.trim(),
    area_id: input.area_id || null,
    latitude: input.latitude,
    longitude: input.longitude,
    google_maps_url: mapsUrl,
    min_price: minPrice,
    max_price: maxPrice,
    price_unit: input.price_unit.trim() || 'đồng/người',
    price_note: input.price_note.trim(),
    status: input.status,
    updated_by: input.actorUserId,
  };

  const resolvedPriceRange =
    (input.price_range ?? '').trim() || inferPriceRangeFromVnd(minPrice, maxPrice);
  const searchKeywords = buildPlaceSearchKeywords([
    cleanName,
    input.address,
    input.short_description,
    input.description,
    input.capacity_note,
    resolvedPriceRange,
    ...(input.extra_search_terms ?? []),
  ]);

  const extendedPayload = {
    ...basePayload,
    price_range: resolvedPriceRange,
    capacity_note: (input.capacity_note ?? '').trim(),
    is_featured: Boolean(input.is_featured),
    search_keywords: searchKeywords,
  };

  let savedPlace: PlaceRow;

  if (input.id) {
    const updateExt =
      input.thumbnail_url !== undefined
        ? { ...extendedPayload, thumbnail_url: thumbUrl }
        : extendedPayload;
    const extRes = await supabase
      .from('places')
      .update(updateExt)
      .eq('id', input.id)
      .select(PLACE_COLUMNS_EXTENDED)
      .single();

    if (!extRes.error) {
      savedPlace = extRes.data as PlaceRow;
    } else {
      const updateLegacy =
        input.thumbnail_url !== undefined
          ? { ...basePayload, thumbnail_url: thumbUrl }
          : basePayload;
      const legacyRes = await supabase
        .from('places')
        .update(updateLegacy)
        .eq('id', input.id)
        .select(PLACE_COLUMNS_LEGACY)
        .single();
      if (legacyRes.error) {
        throw new Error(formatSupabaseError(legacyRes.error, 'Không thể cập nhật địa điểm.'));
      }
      savedPlace = legacyRes.data as PlaceRow;
    }
  } else {
    const extRes = await supabase
      .from('places')
      .insert({
        ...extendedPayload,
        thumbnail_url: thumbUrl,
        created_by: input.actorUserId,
      })
      .select(PLACE_COLUMNS_EXTENDED)
      .single();

    if (!extRes.error) {
      savedPlace = extRes.data as PlaceRow;
    } else {
      const legacyRes = await supabase
        .from('places')
        .insert({
          ...basePayload,
          thumbnail_url: thumbUrl,
          created_by: input.actorUserId,
        })
        .select(PLACE_COLUMNS_LEGACY)
        .single();
      if (legacyRes.error) {
        throw new Error(formatSupabaseError(legacyRes.error, 'Không thể tạo địa điểm mới.'));
      }
      savedPlace = legacyRes.data as PlaceRow;
    }
  }

  // Sync M2M place_categories
  const uniqueCategoryIds = Array.from(new Set(input.category_ids.filter(Boolean)));
  const { error: delCatErr } = await supabase
    .from('place_categories')
    .delete()
    .eq('place_id', savedPlace.id);
  if (delCatErr) {
    throw new Error(formatSupabaseError(delCatErr, 'Không thể cập nhật danh mục cho địa điểm.'));
  }
  if (uniqueCategoryIds.length > 0) {
    const { error: insCatErr } = await supabase.from('place_categories').insert(
      uniqueCategoryIds.map((category_id) => ({
        place_id: savedPlace.id,
        category_id,
      }))
    );
    if (insCatErr) {
      throw new Error(formatSupabaseError(insCatErr, 'Không thể lưu danh mục cho địa điểm.'));
    }
  }

  // Sync M2M place_tags
  const uniqueTagIds = Array.from(new Set(input.tag_ids.filter(Boolean)));
  const { error: delTagErr } = await supabase
    .from('place_tags')
    .delete()
    .eq('place_id', savedPlace.id);
  if (delTagErr) {
    throw new Error(formatSupabaseError(delTagErr, 'Không thể cập nhật tags cho địa điểm.'));
  }
  if (uniqueTagIds.length > 0) {
    const { error: insTagErr } = await supabase.from('place_tags').insert(
      uniqueTagIds.map((tag_id) => ({
        place_id: savedPlace.id,
        tag_id,
      }))
    );
    if (insTagErr) {
      throw new Error(formatSupabaseError(insTagErr, 'Không thể lưu tags cho địa điểm.'));
    }
  }

  invalidatePublicCatalogCache();
  return savedPlace;
}

export async function updatePlaceStatus(
  placeId: string,
  status: PublishStatus,
  actorUserId: string | null
): Promise<PlaceRow> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('places')
    .update({ status, updated_by: actorUserId })
    .eq('id', placeId)
    .select(PLACE_COLUMNS_LEGACY)
    .single();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Không thể cập nhật trạng thái xuất bản.'));
  }
  invalidatePublicCatalogCache();
  return data as PlaceRow;
}

export async function deleteAdminPlace(placeId: string): Promise<void> {
  const supabase = requireSupabaseClient();

  // Best-effort cleanup of uploaded assets in Supabase Storage
  const [imgRes, vidRes] = await Promise.all([
    supabase.from('place_images').select('storage_path').eq('place_id', placeId),
    supabase.from('place_videos').select('storage_path').eq('place_id', placeId),
  ]);

  const imagePaths = (imgRes.data ?? [])
    .map((r) => (r.storage_path as string) || '')
    .filter(Boolean);
  const videoPaths = (vidRes.data ?? [])
    .map((r) => (r.storage_path as string) || '')
    .filter(Boolean);

  if (imagePaths.length > 0) {
    await supabase.storage.from(PLACE_IMAGES_BUCKET).remove(imagePaths);
  }
  if (videoPaths.length > 0) {
    await supabase.storage.from(PLACE_VIDEOS_BUCKET).remove(videoPaths);
  }

  const { error } = await supabase.from('places').delete().eq('id', placeId);
  if (error) {
    throw new Error(formatSupabaseError(error, 'Không thể xóa địa điểm này.'));
  }
  invalidatePublicCatalogCache();
}

/* ==================== MULTI-IMAGE UPLOAD & MANAGEMENT ==================== */

export async function uploadPlaceImages(
  placeId: string,
  files: File[],
  startingOrder: number,
  hasThumbnailAlready: boolean
): Promise<{ uploaded: PlaceImageRow[]; newThumbnailUrl: string | null }> {
  const supabase = requireSupabaseClient();

  // Validate all files upfront before uploading any
  const validated: { file: File; ext: string }[] = [];
  for (const file of files) {
    const check = validateImageFile(file);
    if (!check.ok) {
      throw new Error(check.error);
    }
    validated.push({ file, ext: check.ext });
  }

  const uploaded: PlaceImageRow[] = [];
  let assignedThumb = hasThumbnailAlready;
  let newThumbnailUrl: string | null = null;

  for (let i = 0; i < validated.length; i++) {
    const { file, ext } = validated[i];
    const storagePath = buildSafeStoragePath('places', placeId, ext);

    const { error: uploadErr } = await supabase.storage
      .from(PLACE_IMAGES_BUCKET)
      .upload(storagePath, file, {
        cacheControl: '31536000',
        contentType: file.type,
        upsert: false,
      });

    if (uploadErr) {
      throw new Error(
        formatSupabaseError(
          uploadErr,
          `Không thể tải ảnh "${file.name}" lên Storage bucket ${PLACE_IMAGES_BUCKET}.`
        )
      );
    }

    const { data: pubData } = supabase.storage
      .from(PLACE_IMAGES_BUCKET)
      .getPublicUrl(storagePath);
    const publicUrl = pubData.publicUrl;

    const shouldBeThumb = !assignedThumb;
    const { data: row, error: insertErr } = await supabase
      .from('place_images')
      .insert({
        place_id: placeId,
        image_url: publicUrl,
        storage_path: storagePath,
        is_thumbnail: shouldBeThumb,
        display_order: startingOrder + i,
      })
      .select('id, place_id, image_url, storage_path, is_thumbnail, display_order, created_at')
      .single();

    if (insertErr) {
      // Roll back Storage file if DB insert fails
      await supabase.storage.from(PLACE_IMAGES_BUCKET).remove([storagePath]);
      throw new Error(formatSupabaseError(insertErr, `Không thể lưu thông tin ảnh "${file.name}".`));
    }

    const inserted = row as PlaceImageRow;
    uploaded.push(inserted);

    if (shouldBeThumb) {
      assignedThumb = true;
      newThumbnailUrl = publicUrl;
      await supabase.from('places').update({ thumbnail_url: publicUrl }).eq('id', placeId);
    }
  }

  invalidatePublicCatalogCache();
  return { uploaded, newThumbnailUrl };
}

export async function setPrimaryPlaceImage(placeId: string, image: PlaceImageRow): Promise<void> {
  const supabase = requireSupabaseClient();

  // Clear existing thumbnail first to satisfy unique partial index idx_place_images_single_thumbnail
  const { error: clearErr } = await supabase
    .from('place_images')
    .update({ is_thumbnail: false })
    .eq('place_id', placeId)
    .eq('is_thumbnail', true);
  if (clearErr) {
    throw new Error(formatSupabaseError(clearErr, 'Không thể cập nhật ảnh đại diện.'));
  }

  const { error: setErr } = await supabase
    .from('place_images')
    .update({ is_thumbnail: true })
    .eq('id', image.id);
  if (setErr) {
    throw new Error(formatSupabaseError(setErr, 'Không thể chọn ảnh đại diện mới.'));
  }

  const { error: placeErr } = await supabase
    .from('places')
    .update({ thumbnail_url: image.image_url })
    .eq('id', placeId);
  if (placeErr) {
    throw new Error(formatSupabaseError(placeErr, 'Không thể đồng bộ ảnh đại diện địa điểm.'));
  }
  invalidatePublicCatalogCache();
}

export async function reorderPlaceImages(orderedImages: PlaceImageRow[]): Promise<void> {
  const supabase = requireSupabaseClient();
  await Promise.all(
    orderedImages.map(async (img, idx) => {
      const { error } = await supabase
        .from('place_images')
        .update({ display_order: idx })
        .eq('id', img.id);
      if (error) {
        throw new Error(formatSupabaseError(error, 'Không thể lưu thứ tự hình ảnh.'));
      }
    })
  );
}

export async function deletePlaceImage(
  placeId: string,
  image: PlaceImageRow,
  remainingImages: PlaceImageRow[]
): Promise<{ nextThumbnailId: string | null; nextThumbnailUrl: string }> {
  const supabase = requireSupabaseClient();

  const { error: delErr } = await supabase.from('place_images').delete().eq('id', image.id);
  if (delErr) {
    throw new Error(formatSupabaseError(delErr, 'Không thể xóa ảnh khỏi cơ sở dữ liệu.'));
  }

  if (image.storage_path) {
    await supabase.storage.from(PLACE_IMAGES_BUCKET).remove([image.storage_path]);
  }

  if (image.is_thumbnail) {
    const fallbackImg = remainingImages[0] ?? null;
    if (fallbackImg) {
      await setPrimaryPlaceImage(placeId, fallbackImg);
      return { nextThumbnailId: fallbackImg.id, nextThumbnailUrl: fallbackImg.image_url };
    }
    await supabase.from('places').update({ thumbnail_url: '' }).eq('id', placeId);
    invalidatePublicCatalogCache();
    return { nextThumbnailId: null, nextThumbnailUrl: '' };
  }

  invalidatePublicCatalogCache();
  const currentThumb = remainingImages.find((img) => img.is_thumbnail);
  return {
    nextThumbnailId: currentThumb?.id ?? null,
    nextThumbnailUrl: currentThumb?.image_url ?? '',
  };
}
