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

export async function fetchCategories(): Promise<CategoryRow[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('categories')
    .select('id, name, slug, description, display_order, is_active, created_at')
    .order('display_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) throw new Error(formatSupabaseError(error, 'Không thể tải danh sách danh mục.'));
  return (data ?? []) as CategoryRow[];
}

export async function createCategory(input: {
  name: string;
  slug?: string;
  description?: string;
  display_order?: number;
  is_active?: boolean;
}): Promise<CategoryRow> {
  const supabase = requireSupabaseClient();
  const cleanName = input.name.trim();
  const cleanSlug = (input.slug?.trim() || slugifyVietnamese(cleanName)).toLowerCase();
  if (!cleanName || !cleanSlug) throw new Error('Tên danh mục và slug không được để trống.');

  const { data, error } = await supabase
    .from('categories')
    .insert({
      name: cleanName,
      slug: cleanSlug,
      description: (input.description ?? '').trim(),
      display_order: Number.isFinite(input.display_order) ? Number(input.display_order) : 0,
      is_active: input.is_active ?? true,
    })
    .select('id, name, slug, description, display_order, is_active, created_at')
    .single();

  if (error) throw new Error(formatSupabaseError(error, 'Không thể tạo danh mục mới.'));
  invalidatePublicCatalogCache();
  return data as CategoryRow;
}

export async function updateCategory(
  id: string,
  patch: Partial<
    Pick<CategoryRow, 'name' | 'slug' | 'description' | 'display_order' | 'is_active'>
  >
): Promise<CategoryRow> {
  const supabase = requireSupabaseClient();
  const payload: Record<string, unknown> = {};
  if (patch.name !== undefined) payload.name = patch.name.trim();
  if (patch.slug !== undefined) payload.slug = slugifyVietnamese(patch.slug);
  if (patch.description !== undefined) payload.description = patch.description.trim();
  if (patch.display_order !== undefined) payload.display_order = Number(patch.display_order);
  if (patch.is_active !== undefined) payload.is_active = Boolean(patch.is_active);

  const { data, error } = await supabase
    .from('categories')
    .update(payload)
    .eq('id', id)
    .select('id, name, slug, description, display_order, is_active, created_at')
    .single();

  if (error) throw new Error(formatSupabaseError(error, 'Không thể cập nhật danh mục.'));
  invalidatePublicCatalogCache();
  return data as CategoryRow;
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
    .select('id, name, slug, created_at')
    .order('name', { ascending: true });

  if (error) throw new Error(formatSupabaseError(error, 'Không thể tải danh sách tag.'));
  return (data ?? []) as TagRow[];
}

export async function createTag(input: { name: string; slug?: string }): Promise<TagRow> {
  const supabase = requireSupabaseClient();
  const cleanName = input.name.trim();
  const cleanSlug = (input.slug?.trim() || slugifyVietnamese(cleanName)).toLowerCase();
  if (!cleanName || !cleanSlug) throw new Error('Tên tag và slug không được để trống.');

  const { data, error } = await supabase
    .from('tags')
    .insert({ name: cleanName, slug: cleanSlug })
    .select('id, name, slug, created_at')
    .single();

  if (error) throw new Error(formatSupabaseError(error, 'Không thể tạo tag mới.'));
  invalidatePublicCatalogCache();
  return data as TagRow;
}

export async function updateTag(
  id: string,
  patch: Partial<Pick<TagRow, 'name' | 'slug'>>
): Promise<TagRow> {
  const supabase = requireSupabaseClient();
  const payload: Record<string, unknown> = {};
  if (patch.name !== undefined) payload.name = patch.name.trim();
  if (patch.slug !== undefined) payload.slug = slugifyVietnamese(patch.slug);

  const { data, error } = await supabase
    .from('tags')
    .update(payload)
    .eq('id', id)
    .select('id, name, slug, created_at')
    .single();

  if (error) throw new Error(formatSupabaseError(error, 'Không thể cập nhật tag.'));
  invalidatePublicCatalogCache();
  return data as TagRow;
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
