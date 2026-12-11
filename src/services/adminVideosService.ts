import {
  buildSafeStoragePath,
  parseTikTokUrl,
  PLACE_IMAGES_BUCKET,
  PLACE_VIDEOS_BUCKET,
  resolveTikTokShortUrl,
  validateImageFile,
  validateVideoFile,
} from '../lib/mediaValidation';
import { formatSupabaseError, isSafeHttpUrl, requireSupabaseClient } from '../lib/supabase';
import { invalidatePublicCatalogCache } from './publicCatalogService';
import {
  AdminPlaceOption,
  AdminVideoWithPlace,
  PlaceVideoRow,
  PublishStatus,
  VideoAspectRatio,
  VideoSourceType,
} from '../types/admin';

const VIDEO_COLUMNS =
  'id, place_id, title, source_type, source_url, embed_url, storage_path, thumbnail_url, aspect_ratio, description, display_order, status, created_by, created_at, updated_at';

interface RawVideoRow extends PlaceVideoRow {
  places: { name: string; status: PublishStatus } | { name: string; status: PublishStatus }[] | null;
}

export async function fetchAdminVideos(): Promise<AdminVideoWithPlace[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('place_videos')
    .select(`${VIDEO_COLUMNS}, places(name, status)`)
    .order('updated_at', { ascending: false })
    .order('display_order', { ascending: true });

  if (error) {
    throw new Error(formatSupabaseError(error, 'Không thể tải danh sách video review.'));
  }

  return ((data ?? []) as unknown as RawVideoRow[]).map((row) => {
    const placeObj = Array.isArray(row.places) ? row.places[0] : row.places;
    return {
      id: row.id,
      place_id: row.place_id,
      title: row.title,
      source_type: row.source_type,
      source_url: row.source_url,
      embed_url: row.embed_url,
      storage_path: row.storage_path,
      thumbnail_url: row.thumbnail_url,
      aspect_ratio: row.aspect_ratio,
      description: row.description,
      display_order: row.display_order,
      status: row.status,
      created_by: row.created_by,
      created_at: row.created_at,
      updated_at: row.updated_at,
      place_name: placeObj?.name ?? 'Không rõ địa điểm',
      place_status: placeObj?.status ?? null,
    };
  });
}

export async function fetchPlaceOptions(): Promise<AdminPlaceOption[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('places')
    .select('id, name, status')
    .order('name', { ascending: true });

  if (error) {
    throw new Error(formatSupabaseError(error, 'Không thể tải danh sách địa điểm.'));
  }
  return (data ?? []) as AdminPlaceOption[];
}

export interface SaveVideoInput {
  id?: string | null;
  place_id: string;
  title: string;
  source_type: VideoSourceType;
  tiktok_url?: string;
  video_file?: File | null;
  existing_source_url?: string;
  existing_storage_path?: string;
  thumbnail_file?: File | null;
  thumbnail_url?: string;
  aspect_ratio: VideoAspectRatio;
  description: string;
  display_order: number;
  status: PublishStatus;
  actorUserId: string | null;
}

export async function saveAdminVideo(input: SaveVideoInput): Promise<AdminVideoWithPlace> {
  const supabase = requireSupabaseClient();

  const cleanTitle = input.title.trim();
  if (!input.place_id) {
    throw new Error('Vui lòng chọn địa điểm gắn với video này.');
  }
  if (!cleanTitle) {
    throw new Error('Vui lòng nhập tiêu đề video review.');
  }

  let sourceUrl = (input.existing_source_url ?? '').trim();
  let embedUrl = '';
  let storagePath = (input.existing_storage_path ?? '').trim();
  let uploadedNewVideoPath: string | null = null;
  let uploadedNewThumbPath: string | null = null;

  if (input.source_type === 'tiktok') {
    const parsed = parseTikTokUrl(input.tiktok_url ?? '');
    if (!parsed.valid) {
      throw new Error(parsed.error || 'Đường dẫn TikTok không hợp lệ.');
    }
    sourceUrl = parsed.normalizedSourceUrl;
    embedUrl = parsed.embedUrl;
    if (parsed.isShortLink && !embedUrl) {
      const resolved = await resolveTikTokShortUrl(parsed.normalizedSourceUrl);
      if (resolved.ok && resolved.playerUrl) {
        embedUrl = resolved.playerUrl;
        if (resolved.resolvedUrl) {
          sourceUrl = resolved.resolvedUrl;
        }
      }
    }
    storagePath = '';
  } else {
    // Uploaded video file
    if (input.video_file) {
      const check = validateVideoFile(input.video_file);
      if (!check.ok) throw new Error(check.error);

      const path = buildSafeStoragePath('videos', input.place_id, check.ext);
      const { error: uploadErr } = await supabase.storage
        .from(PLACE_VIDEOS_BUCKET)
        .upload(path, input.video_file, {
          cacheControl: '31536000',
          contentType: input.video_file.type,
          upsert: false,
        });

      if (uploadErr) {
        throw new Error(
          formatSupabaseError(
            uploadErr,
            `Không thể tải video lên Storage bucket ${PLACE_VIDEOS_BUCKET}.`
          )
        );
      }

      const { data: pub } = supabase.storage.from(PLACE_VIDEOS_BUCKET).getPublicUrl(path);
      sourceUrl = pub.publicUrl;
      storagePath = path;
      embedUrl = '';
      uploadedNewVideoPath = path;
    } else if (!sourceUrl && !storagePath) {
      throw new Error('Vui lòng chọn tệp video MP4 hoặc WebM (tối đa 50 MB).');
    }
  }

  let thumbnailUrl = (input.thumbnail_url ?? '').trim();
  if (input.thumbnail_file) {
    const check = validateImageFile(input.thumbnail_file);
    if (!check.ok) {
      if (uploadedNewVideoPath) {
        await supabase.storage.from(PLACE_VIDEOS_BUCKET).remove([uploadedNewVideoPath]);
      }
      throw new Error(check.error);
    }

    const thumbPath = buildSafeStoragePath('video-thumbs', input.place_id, check.ext);
    const { error: thumbErr } = await supabase.storage
      .from(PLACE_IMAGES_BUCKET)
      .upload(thumbPath, input.thumbnail_file, {
        cacheControl: '31536000',
        contentType: input.thumbnail_file.type,
        upsert: false,
      });

    if (thumbErr) {
      if (uploadedNewVideoPath) {
        await supabase.storage.from(PLACE_VIDEOS_BUCKET).remove([uploadedNewVideoPath]);
      }
      throw new Error(formatSupabaseError(thumbErr, 'Không thể tải ảnh bìa video lên Storage.'));
    }

    const { data: pubThumb } = supabase.storage.from(PLACE_IMAGES_BUCKET).getPublicUrl(thumbPath);
    thumbnailUrl = pubThumb.publicUrl;
    uploadedNewThumbPath = thumbPath;
  } else if (thumbnailUrl && !isSafeHttpUrl(thumbnailUrl)) {
    throw new Error('URL ảnh bìa video phải bắt đầu bằng https:// hoặc http://.');
  }

  const payload = {
    place_id: input.place_id,
    title: cleanTitle,
    source_type: input.source_type,
    source_url: sourceUrl,
    embed_url: embedUrl,
    storage_path: storagePath,
    thumbnail_url: thumbnailUrl,
    aspect_ratio: input.aspect_ratio,
    description: input.description.trim(),
    display_order: Number.isFinite(input.display_order) ? Number(input.display_order) : 0,
    status: input.status,
  };

  try {
    let savedRow: RawVideoRow;
    if (input.id) {
      const { data, error } = await supabase
        .from('place_videos')
        .update(payload)
        .eq('id', input.id)
        .select(`${VIDEO_COLUMNS}, places(name, status)`)
        .single();
      if (error) throw error;
      savedRow = data as unknown as RawVideoRow;

      // Remove previous uploaded video file if replaced or switched to TikTok
      if (
        input.existing_storage_path &&
        input.existing_storage_path !== storagePath
      ) {
        await supabase.storage.from(PLACE_VIDEOS_BUCKET).remove([input.existing_storage_path]);
      }
    } else {
      const { data, error } = await supabase
        .from('place_videos')
        .insert({
          ...payload,
          created_by: input.actorUserId,
        })
        .select(`${VIDEO_COLUMNS}, places(name, status)`)
        .single();
      if (error) throw error;
      savedRow = data as unknown as RawVideoRow;
    }

    const placeObj = Array.isArray(savedRow.places) ? savedRow.places[0] : savedRow.places;
    invalidatePublicCatalogCache();
    return {
      ...savedRow,
      place_name: placeObj?.name ?? 'Không rõ địa điểm',
      place_status: placeObj?.status ?? null,
    };
  } catch (err) {
    // Roll back newly uploaded Storage assets if DB write fails
    if (uploadedNewVideoPath) {
      await supabase.storage.from(PLACE_VIDEOS_BUCKET).remove([uploadedNewVideoPath]);
    }
    if (uploadedNewThumbPath) {
      await supabase.storage.from(PLACE_IMAGES_BUCKET).remove([uploadedNewThumbPath]);
    }
    throw new Error(formatSupabaseError(err, 'Không thể lưu video review.'));
  }
}

export async function updateVideoStatus(
  videoId: string,
  status: PublishStatus
): Promise<PlaceVideoRow> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('place_videos')
    .update({ status })
    .eq('id', videoId)
    .select(VIDEO_COLUMNS)
    .single();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Không thể cập nhật trạng thái video.'));
  }
  invalidatePublicCatalogCache();
  return data as PlaceVideoRow;
}

export async function deleteAdminVideo(video: PlaceVideoRow): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase.from('place_videos').delete().eq('id', video.id);
  if (error) {
    throw new Error(formatSupabaseError(error, 'Không thể xóa video review.'));
  }

  if (video.storage_path) {
    await supabase.storage.from(PLACE_VIDEOS_BUCKET).remove([video.storage_path]);
  }
  invalidatePublicCatalogCache();
}
