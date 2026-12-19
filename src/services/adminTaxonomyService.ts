import { formatSupabaseError, requireSupabaseClient, slugifyVietnamese } from '../lib/supabase';
import { AdminProfile, AdminRole, AreaRow, CategoryRow, TagRow } from '../types/admin';
import { invalidatePublicCatalogCache } from './publicCatalogService';

/* ==================== AREAS CRUD ==================== */

export async function fetchAreas(): Promise<AreaRow[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('areas')
    .select('id, name, slug, description, display_order, is_active, created_at')
    .order('display_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) throw new Error(formatSupabaseError(error, 'Không thể tải danh sách khu vực.'));
  return (data ?? []) as AreaRow[];
}

export async function createArea(input: {
  name: string;
  slug?: string;
  description?: string;
  display_order?: number;
  is_active?: boolean;
}): Promise<AreaRow> {
  const supabase = requireSupabaseClient();
  const cleanName = input.name.trim();
  const cleanSlug = (input.slug?.trim() || slugifyVietnamese(cleanName)).toLowerCase();
  if (!cleanName || !cleanSlug) throw new Error('Tên khu vực và slug không được để trống.');

  const { data, error } = await supabase
    .from('areas')
    .insert({
      name: cleanName,
      slug: cleanSlug,
      description: (input.description ?? '').trim(),
      display_order: Number.isFinite(input.display_order) ? Number(input.display_order) : 0,
      is_active: input.is_active ?? true,
    })
    .select('id, name, slug, description, display_order, is_active, created_at')
    .single();

  if (error) throw new Error(formatSupabaseError(error, 'Không thể tạo khu vực mới.'));
  invalidatePublicCatalogCache();
  return data as AreaRow;
}

export async function updateArea(
  id: string,
  patch: Partial<Pick<AreaRow, 'name' | 'slug' | 'description' | 'display_order' | 'is_active'>>
): Promise<AreaRow> {
  const supabase = requireSupabaseClient();
  const payload: Record<string, unknown> = {};
  if (patch.name !== undefined) payload.name = patch.name.trim();
  if (patch.slug !== undefined) payload.slug = slugifyVietnamese(patch.slug);
  if (patch.description !== undefined) payload.description = patch.description.trim();
  if (patch.display_order !== undefined) payload.display_order = Number(patch.display_order);
  if (patch.is_active !== undefined) payload.is_active = Boolean(patch.is_active);

  const { data, error } = await supabase
    .from('areas')
    .update(payload)
    .eq('id', id)
    .select('id, name, slug, description, display_order, is_active, created_at')
    .single();

  if (error) throw new Error(formatSupabaseError(error, 'Không thể cập nhật khu vực.'));
  invalidatePublicCatalogCache();
  return data as AreaRow;
}

export async function deleteArea(id: string): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase.from('areas').delete().eq('id', id);
  if (error) throw new Error(formatSupabaseError(error, 'Không thể xóa khu vực.'));
  invalidatePublicCatalogCache();
}

/* ==================== CATEGORIES CRUD ==================== */

const CATEGORY_SELECT_EXTENDED =
  'id, name, slug, description, display_order, is_active, parent_id, synonyms, created_at';
const CATEGORY_SELECT_LEGACY =
  'id, name, slug, description, display_order, is_active, created_at';

let lastFetchUsedLegacyCategorySchema = false;

export function isCategoryMigration003Missing(): boolean {
  return lastFetchUsedLegacyCategorySchema;
}

export async function fetchCategories(): Promise<CategoryRow[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('categories')
    .select(CATEGORY_SELECT_EXTENDED)
    .order('display_order', { ascending: true })
    .order('name', { ascending: true });

  if (!error) {
    lastFetchUsedLegacyCategorySchema = false;
    return (data ?? []) as CategoryRow[];
  }

  // Fallback if migration 003 has not been run yet
  lastFetchUsedLegacyCategorySchema = true;
  const legacy = await supabase
    .from('categories')
    .select(CATEGORY_SELECT_LEGACY)
    .order('display_order', { ascending: true })
    .order('name', { ascending: true });

  if (legacy.error) {
    throw new Error(formatSupabaseError(legacy.error, 'Không thể tải danh sách danh mục.'));
  }
  return (legacy.data ?? []) as CategoryRow[];
}

export async function createCategory(input: {
  name: string;
  slug?: string;
  description?: string;
  display_order?: number;
  is_active?: boolean;
  parent_id?: string | null;
  synonyms?: string[];
}): Promise<CategoryRow> {
  const supabase = requireSupabaseClient();
  const cleanName = input.name.trim();
  const cleanSlug = (input.slug?.trim() || slugifyVietnamese(cleanName)).toLowerCase();
  if (!cleanName || !cleanSlug) throw new Error('Tên danh mục và slug không được để trống.');

  const basePayload = {
    name: cleanName,
    slug: cleanSlug,
    description: (input.description ?? '').trim(),
    display_order: Number.isFinite(input.display_order) ? Number(input.display_order) : 0,
    is_active: input.is_active ?? true,
  };

  const extendedPayload = {
    ...basePayload,
    parent_id: input.parent_id || null,
    synonyms: Array.isArray(input.synonyms)
      ? Array.from(new Set(input.synonyms.map((s) => s.trim().toLowerCase()).filter(Boolean)))
      : [],
  };

  const { data, error } = await supabase
    .from('categories')
    .insert(extendedPayload)
    .select(CATEGORY_SELECT_EXTENDED)
    .single();

  if (!error) {
    invalidatePublicCatalogCache();
    return data as CategoryRow;
  }

  // Fallback if migration 003 not applied yet
  const legacy = await supabase
    .from('categories')
    .insert(basePayload)
    .select(CATEGORY_SELECT_LEGACY)
    .single();

  if (legacy.error) {
    throw new Error(formatSupabaseError(legacy.error, 'Không thể tạo danh mục mới.'));
  }
  invalidatePublicCatalogCache();
  return legacy.data as CategoryRow;
}

export async function updateCategory(
  id: string,
  patch: Partial<
    Pick<
      CategoryRow,
      'name' | 'slug' | 'description' | 'display_order' | 'is_active' | 'parent_id' | 'synonyms'
    >
  >
): Promise<CategoryRow> {
  const supabase = requireSupabaseClient();
  const payload: Record<string, unknown> = {};
  if (patch.name !== undefined) payload.name = patch.name.trim();
  if (patch.slug !== undefined) payload.slug = slugifyVietnamese(patch.slug);
  if (patch.description !== undefined) payload.description = patch.description.trim();
  if (patch.display_order !== undefined) payload.display_order = Number(patch.display_order);
  if (patch.is_active !== undefined) payload.is_active = Boolean(patch.is_active);
  if (patch.parent_id !== undefined) payload.parent_id = patch.parent_id || null;
  if (patch.synonyms !== undefined) {
    payload.synonyms = Array.from(
      new Set(patch.synonyms.map((s) => s.trim().toLowerCase()).filter(Boolean))
    );
  }

  const { data, error } = await supabase
    .from('categories')
    .update(payload)
    .eq('id', id)
    .select(CATEGORY_SELECT_EXTENDED)
    .single();

  if (!error) {
    invalidatePublicCatalogCache();
    return data as CategoryRow;
  }

  // Fallback without extended columns
  delete payload.parent_id;
  delete payload.synonyms;
  const legacy = await supabase
    .from('categories')
    .update(payload)
    .eq('id', id)
    .select(CATEGORY_SELECT_LEGACY)
    .single();

  if (legacy.error) {
    throw new Error(formatSupabaseError(legacy.error, 'Không thể cập nhật danh mục.'));
  }
  invalidatePublicCatalogCache();
  return legacy.data as CategoryRow;
}

export async function deleteCategory(id: string): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase.from('categories').delete().eq('id', id);
  if (error) throw new Error(formatSupabaseError(error, 'Không thể xóa danh mục.'));
  invalidatePublicCatalogCache();
}

/* ==================== TAGS CRUD ==================== */

export async function fetchTags(): Promise<TagRow[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('tags')
    .select('id, name, slug, tag_group, created_at')
    .order('name', { ascending: true });

  if (!error) return (data ?? []) as TagRow[];

  const legacy = await supabase
    .from('tags')
    .select('id, name, slug, created_at')
    .order('name', { ascending: true });

  if (legacy.error) throw new Error(formatSupabaseError(legacy.error, 'Không thể tải danh sách tag.'));
  return (legacy.data ?? []) as TagRow[];
}

export async function createTag(input: {
  name: string;
  slug?: string;
  tag_group?: 'group_size' | 'budget' | 'utility';
}): Promise<TagRow> {
  const supabase = requireSupabaseClient();
  const cleanName = input.name.trim();
  const cleanSlug = (input.slug?.trim() || slugifyVietnamese(cleanName)).toLowerCase();
  if (!cleanName || !cleanSlug) throw new Error('Tên tag và slug không được để trống.');

  const { data, error } = await supabase
    .from('tags')
    .insert({ name: cleanName, slug: cleanSlug, tag_group: input.tag_group || 'utility' })
    .select('id, name, slug, tag_group, created_at')
    .single();

  if (!error) {
    invalidatePublicCatalogCache();
    return data as TagRow;
  }

  const legacy = await supabase
    .from('tags')
    .insert({ name: cleanName, slug: cleanSlug })
    .select('id, name, slug, created_at')
    .single();

  if (legacy.error) throw new Error(formatSupabaseError(legacy.error, 'Không thể tạo tag mới.'));
  invalidatePublicCatalogCache();
  return legacy.data as TagRow;
}

export async function updateTag(
  id: string,
  patch: Partial<Pick<TagRow, 'name' | 'slug' | 'tag_group'>>
): Promise<TagRow> {
  const supabase = requireSupabaseClient();
  const payload: Record<string, unknown> = {};
  if (patch.name !== undefined) payload.name = patch.name.trim();
  if (patch.slug !== undefined) payload.slug = slugifyVietnamese(patch.slug);
  if (patch.tag_group !== undefined) payload.tag_group = patch.tag_group;

  const { data, error } = await supabase
    .from('tags')
    .update(payload)
    .eq('id', id)
    .select('id, name, slug, tag_group, created_at')
    .single();

  if (!error) {
    invalidatePublicCatalogCache();
    return data as TagRow;
  }

  delete payload.tag_group;
  const legacy = await supabase
    .from('tags')
    .update(payload)
    .eq('id', id)
    .select('id, name, slug, created_at')
    .single();

  if (legacy.error) throw new Error(formatSupabaseError(legacy.error, 'Không thể cập nhật tag.'));
  invalidatePublicCatalogCache();
  return legacy.data as TagRow;
}

export async function deleteTag(id: string): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase.from('tags').delete().eq('id', id);
  if (error) throw new Error(formatSupabaseError(error, 'Không thể xóa tag.'));
  invalidatePublicCatalogCache();
}

/* ==================== ADMIN PROFILES (Super Admin Only) ==================== */

export async function fetchAdminProfiles(): Promise<AdminProfile[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('admin_profiles')
    .select('user_id, email, display_name, role, is_active, created_at, updated_at')
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(formatSupabaseError(error, 'Không thể tải danh sách tài khoản quản trị.'));
  }
  return (data ?? []) as AdminProfile[];
}

export async function updateAdminProfile(
  userId: string,
  patch: Partial<{ display_name: string; role: AdminRole; is_active: boolean }>
): Promise<AdminProfile> {
  const supabase = requireSupabaseClient();
  const payload: Record<string, unknown> = {};
  if (patch.display_name !== undefined) payload.display_name = patch.display_name.trim();
  if (patch.role !== undefined) payload.role = patch.role;
  if (patch.is_active !== undefined) payload.is_active = Boolean(patch.is_active);

  const { data, error } = await supabase
    .from('admin_profiles')
    .update(payload)
    .eq('user_id', userId)
    .select('user_id, email, display_name, role, is_active, created_at, updated_at')
    .single();

  if (error) {
    throw new Error(formatSupabaseError(error, 'Không thể cập nhật quyền tài khoản quản trị.'));
  }
  return data as AdminProfile;
}

/* ==================== QUICK OVERVIEW COUNTS ==================== */

export interface AdminQuickOverviewCounts {
  placesPublished: number;
  placesDraft: number;
  placesArchived: number;
  videosPublished: number;
  videosDraft: number;
  areasActive: number;
  categoriesActive: number;
  tagsTotal: number;
}

export async function fetchQuickOverviewCounts(): Promise<AdminQuickOverviewCounts> {
  const supabase = requireSupabaseClient();
  const [
    placesPublishedRes,
    placesDraftRes,
    placesArchivedRes,
    videosPublishedRes,
    videosDraftRes,
    areasActiveRes,
    categoriesActiveRes,
    tagsTotalRes,
  ] = await Promise.all([
    supabase.from('places').select('id', { count: 'exact', head: true }).eq('status', 'published'),
    supabase.from('places').select('id', { count: 'exact', head: true }).eq('status', 'draft'),
    supabase.from('places').select('id', { count: 'exact', head: true }).eq('status', 'archived'),
    supabase
      .from('place_videos')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'published'),
    supabase
      .from('place_videos')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'draft'),
    supabase.from('areas').select('id', { count: 'exact', head: true }).eq('is_active', true),
    supabase.from('categories').select('id', { count: 'exact', head: true }).eq('is_active', true),
    supabase.from('tags').select('id', { count: 'exact', head: true }),
  ]);

  return {
    placesPublished: placesPublishedRes.count ?? 0,
    placesDraft: placesDraftRes.count ?? 0,
    placesArchived: placesArchivedRes.count ?? 0,
    videosPublished: videosPublishedRes.count ?? 0,
    videosDraft: videosDraftRes.count ?? 0,
    areasActive: areasActiveRes.count ?? 0,
    categoriesActive: categoriesActiveRes.count ?? 0,
    tagsTotal: tagsTotalRes.count ?? 0,
  };
}
