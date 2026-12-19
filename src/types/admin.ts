export type AdminRole = 'super_admin' | 'editor' | 'viewer';
export type PublishStatus = 'draft' | 'published' | 'archived';
export type VideoSourceType = 'tiktok' | 'uploaded';
export type VideoAspectRatio = 'landscape' | 'portrait' | 'square';
export type AnalyticsEventType =
  | 'place_impression'
  | 'place_like'
  | 'place_skip'
  | 'place_open_map';

export interface AdminProfile {
  user_id: string;
  email: string;
  display_name: string;
  role: AdminRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AreaRow {
  id: string;
  name: string;
  slug: string;
  description: string;
  display_order: number;
  is_active: boolean;
  created_at: string;
}

export interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  description: string;
  display_order: number;
  is_active: boolean;
  parent_id?: string | null;
  synonyms?: string[];
  created_at: string;
}

export interface TagRow {
  id: string;
  name: string;
  slug: string;
  tag_group?: 'group_size' | 'budget' | 'utility';
  created_at: string;
}

export interface PlaceRow {
  id: string;
  name: string;
  slug: string;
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
  search_keywords?: string;
  thumbnail_url: string;
  status: PublishStatus;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlaceImageRow {
  id: string;
  place_id: string;
  image_url: string;
  storage_path: string;
  is_thumbnail: boolean;
  display_order: number;
  created_at: string;
}

export interface PlaceVideoRow {
  id: string;
  place_id: string;
  title: string;
  source_type: VideoSourceType;
  source_url: string;
  embed_url: string;
  storage_path: string;
  thumbnail_url: string;
  aspect_ratio: VideoAspectRatio;
  description: string;
  display_order: number;
  status: PublishStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlaceAnalyticsRow {
  id: string;
  place_id: string | null;
  event_type: AnalyticsEventType;
  room_id: string | null;
  session_id: string | null;
  created_at: string;
}

export type AdminRoute =
  | { page: 'login' }
  | { page: 'dashboard' }
  | { page: 'places' }
  | { page: 'place-new' }
  | { page: 'place-edit'; placeId: string }
  | { page: 'videos' }
  | { page: 'categories' }
  | { page: 'feedback' }
  | { page: 'users' };

export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: 'Super Admin',
  editor: 'Biên tập viên (Editor)',
  viewer: 'Chỉ xem (Viewer)',
};

export const PUBLISH_STATUS_LABELS: Record<PublishStatus, string> = {
  draft: 'Nháp',
  published: 'Đã xuất bản',
  archived: 'Lưu trữ',
};

export const VIDEO_ASPECT_LABELS: Record<VideoAspectRatio, string> = {
  portrait: 'Dọc (9:16)',
  landscape: 'Ngang (16:9)',
  square: 'Vuông (1:1)',
};

export const VIDEO_SOURCE_LABELS: Record<VideoSourceType, string> = {
  tiktok: 'TikTok',
  uploaded: 'Tải lên',
};

export interface AdminPlaceWithRelations extends PlaceRow {
  area_name: string;
  category_ids: string[];
  tag_ids: string[];
  images_count: number;
  videos_count: number;
}

export interface AdminPlaceDetail extends PlaceRow {
  category_ids: string[];
  tag_ids: string[];
  images: PlaceImageRow[];
  videos: PlaceVideoRow[];
}

export interface AdminVideoWithPlace extends PlaceVideoRow {
  place_name: string;
  place_status: PublishStatus | null;
}

export interface AdminPlaceOption {
  id: string;
  name: string;
  status: PublishStatus;
}
