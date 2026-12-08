-- ============================================================================
-- CHỐT KÈO — SUPABASE SCHEMA, INDEXES, TRIGGERS, RLS & STORAGE MIGRATION
-- File: supabase/migrations/001_chot_keo_admin_schema.sql
-- Target: Run directly in Supabase SQL Editor (idempotent where possible)
-- ============================================================================

-- 0. Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. TABLES (10 Core Tables)
-- ============================================================================

-- 1.1 Admin Profiles & RBAC (Never rely on user_metadata for roles)
CREATE TABLE IF NOT EXISTS public.admin_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'viewer'
    CHECK (role IN ('super_admin', 'editor', 'viewer')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.2 Areas (Dynamic replacement for AREA_PRESETS)
CREATE TABLE IF NOT EXISTS public.areas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.3 Activity Categories (Dynamic replacement for ActivityType presets)
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.4 Descriptive Tags
CREATE TABLE IF NOT EXISTS public.tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.5 Places (Single source of truth for Admin CMS + User Tinder Swipe)
CREATE TABLE IF NOT EXISTS public.places (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  short_description TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  area_id UUID REFERENCES public.areas(id) ON DELETE SET NULL,
  latitude DOUBLE PRECISION CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  longitude DOUBLE PRECISION CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
  google_maps_url TEXT NOT NULL DEFAULT ''
    CHECK (google_maps_url = '' OR google_maps_url ~* '^https?://'),
  min_price BIGINT NOT NULL DEFAULT 0 CHECK (min_price >= 0),
  max_price BIGINT NOT NULL DEFAULT 0 CHECK (max_price >= min_price),
  price_unit TEXT NOT NULL DEFAULT 'đồng/người',
  price_note TEXT NOT NULL DEFAULT '',
  thumbnail_url TEXT NOT NULL DEFAULT ''
    CHECK (thumbnail_url = '' OR thumbnail_url ~* '^https?://'),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.6 Place <-> Categories (Many-to-Many)
CREATE TABLE IF NOT EXISTS public.place_categories (
  place_id UUID NOT NULL REFERENCES public.places(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  PRIMARY KEY (place_id, category_id)
);

-- 1.7 Place <-> Tags (Many-to-Many)
CREATE TABLE IF NOT EXISTS public.place_tags (
  place_id UUID NOT NULL REFERENCES public.places(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  PRIMARY KEY (place_id, tag_id)
);

-- 1.8 Place Images (Stored in Supabase Storage bucket `place-images`, no binary in DB)
CREATE TABLE IF NOT EXISTS public.place_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id UUID NOT NULL REFERENCES public.places(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL CHECK (image_url ~* '^https?://'),
  storage_path TEXT NOT NULL DEFAULT '',
  is_thumbnail BOOLEAN NOT NULL DEFAULT FALSE,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1.9 Place Videos (TikTok Embed OR Uploaded MP4/WebM in bucket `place-videos`)
CREATE TABLE IF NOT EXISTS public.place_videos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id UUID NOT NULL REFERENCES public.places(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('tiktok', 'uploaded')),
  source_url TEXT NOT NULL DEFAULT ''
    CHECK (source_url = '' OR source_url ~* '^https?://'),
  embed_url TEXT NOT NULL DEFAULT ''
    CHECK (embed_url = '' OR embed_url ~* '^https?://'),
  storage_path TEXT NOT NULL DEFAULT '',
  thumbnail_url TEXT NOT NULL DEFAULT ''
    CHECK (thumbnail_url = '' OR thumbnail_url ~* '^https?://'),
  aspect_ratio TEXT NOT NULL DEFAULT 'portrait'
    CHECK (aspect_ratio IN ('landscape', 'portrait', 'square')),
  description TEXT NOT NULL DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT place_videos_source_consistency CHECK (
    (source_type = 'tiktok' AND source_url <> '')
    OR
    (source_type = 'uploaded' AND (source_url <> '' OR storage_path <> ''))
  )
);

-- 1.10 Place Analytics (Real interaction telemetry from User Web App)
CREATE TABLE IF NOT EXISTS public.place_analytics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  place_id UUID REFERENCES public.places(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL
    CHECK (event_type IN ('place_impression', 'place_like', 'place_skip', 'place_open_map')),
  room_id TEXT NULL CHECK (room_id IS NULL OR char_length(room_id) <= 64),
  session_id TEXT NULL CHECK (session_id IS NULL OR char_length(session_id) <= 128),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 2. INDEXES
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_admin_profiles_role_active
  ON public.admin_profiles (role, is_active);

CREATE INDEX IF NOT EXISTS idx_areas_active_order
  ON public.areas (is_active, display_order, name);

CREATE INDEX IF NOT EXISTS idx_categories_active_order
  ON public.categories (is_active, display_order, name);

CREATE INDEX IF NOT EXISTS idx_tags_name
  ON public.tags (name);

CREATE INDEX IF NOT EXISTS idx_places_status_area
  ON public.places (status, area_id);

CREATE INDEX IF NOT EXISTS idx_places_price_range
  ON public.places (status, min_price, max_price);

CREATE INDEX IF NOT EXISTS idx_places_updated_at
  ON public.places (updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_place_categories_category_id
  ON public.place_categories (category_id);

CREATE INDEX IF NOT EXISTS idx_place_tags_tag_id
  ON public.place_tags (tag_id);

CREATE INDEX IF NOT EXISTS idx_place_images_place_order
  ON public.place_images (place_id, display_order, created_at);

-- Guarantee at most one primary thumbnail image per place
CREATE UNIQUE INDEX IF NOT EXISTS idx_place_images_single_thumbnail
  ON public.place_images (place_id)
  WHERE is_thumbnail = TRUE;

CREATE INDEX IF NOT EXISTS idx_place_videos_place_status_order
  ON public.place_videos (place_id, status, display_order);

CREATE INDEX IF NOT EXISTS idx_place_videos_updated_at
  ON public.place_videos (updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_place_analytics_event_created
  ON public.place_analytics (event_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_place_analytics_place_event
  ON public.place_analytics (place_id, event_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_place_analytics_created_at
  ON public.place_analytics (created_at DESC);

-- ============================================================================
-- 3. TRIGGERS (Auto-update updated_at)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_admin_profiles_updated_at ON public.admin_profiles;
CREATE TRIGGER trg_admin_profiles_updated_at
  BEFORE UPDATE ON public.admin_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_places_updated_at ON public.places;
CREATE TRIGGER trg_places_updated_at
  BEFORE UPDATE ON public.places
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_place_videos_updated_at ON public.place_videos;
CREATE TRIGGER trg_place_videos_updated_at
  BEFORE UPDATE ON public.place_videos
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 4. SECURITY DEFINER RLS HELPER FUNCTIONS (Anti-Recursion)
-- ============================================================================
-- These functions run with definer privileges and pinned search_path = public
-- so RLS policies on admin_profiles (and all other tables) can safely inspect
-- the current user's role without triggering infinite RLS recursion.

CREATE OR REPLACE FUNCTION public.get_my_admin_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ap.role
  FROM public.admin_profiles ap
  WHERE ap.user_id = auth.uid()
    AND ap.is_active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    public.get_my_admin_role() IN ('super_admin', 'editor', 'viewer'),
    FALSE
  );
$$;

CREATE OR REPLACE FUNCTION public.can_edit_content()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    public.get_my_admin_role() IN ('super_admin', 'editor'),
    FALSE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    public.get_my_admin_role() = 'super_admin',
    FALSE
  );
$$;

REVOKE ALL ON FUNCTION public.get_my_admin_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_active_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_edit_content() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_my_admin_role() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_active_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_edit_content() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO anon, authenticated;

-- ============================================================================
-- 5. ENABLE ROW LEVEL SECURITY ON ALL 10 TABLES
-- ============================================================================

ALTER TABLE public.admin_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.places ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.place_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.place_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.place_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.place_videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.place_analytics ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 6. DATABASE RLS POLICIES
-- ============================================================================

-- 6.1 admin_profiles
DROP POLICY IF EXISTS "admin_profiles_select_self_or_super_admin" ON public.admin_profiles;
CREATE POLICY "admin_profiles_select_self_or_super_admin"
  ON public.admin_profiles
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "admin_profiles_insert_super_admin" ON public.admin_profiles;
CREATE POLICY "admin_profiles_insert_super_admin"
  ON public.admin_profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "admin_profiles_update_super_admin" ON public.admin_profiles;
CREATE POLICY "admin_profiles_update_super_admin"
  ON public.admin_profiles
  FOR UPDATE
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "admin_profiles_delete_super_admin" ON public.admin_profiles;
CREATE POLICY "admin_profiles_delete_super_admin"
  ON public.admin_profiles
  FOR DELETE
  TO authenticated
  USING (public.is_super_admin() AND user_id <> auth.uid());

-- 6.2 areas
DROP POLICY IF EXISTS "areas_select_public_active_or_admin" ON public.areas;
CREATE POLICY "areas_select_public_active_or_admin"
  ON public.areas
  FOR SELECT
  TO anon, authenticated
  USING (is_active = TRUE OR public.is_active_admin());

DROP POLICY IF EXISTS "areas_insert_editor" ON public.areas;
CREATE POLICY "areas_insert_editor"
  ON public.areas
  FOR INSERT
  TO authenticated
  WITH CHECK (public.can_edit_content());

DROP POLICY IF EXISTS "areas_update_editor" ON public.areas;
CREATE POLICY "areas_update_editor"
  ON public.areas
  FOR UPDATE
  TO authenticated
  USING (public.can_edit_content())
  WITH CHECK (public.can_edit_content());

DROP POLICY IF EXISTS "areas_delete_editor" ON public.areas;
CREATE POLICY "areas_delete_editor"
  ON public.areas
  FOR DELETE
  TO authenticated
  USING (public.can_edit_content());

-- 6.3 categories
DROP POLICY IF EXISTS "categories_select_public_active_or_admin" ON public.categories;
CREATE POLICY "categories_select_public_active_or_admin"
  ON public.categories
  FOR SELECT
  TO anon, authenticated
  USING (is_active = TRUE OR public.is_active_admin());

DROP POLICY IF EXISTS "categories_insert_editor" ON public.categories;
CREATE POLICY "categories_insert_editor"
  ON public.categories
  FOR INSERT
  TO authenticated
  WITH CHECK (public.can_edit_content());

DROP POLICY IF EXISTS "categories_update_editor" ON public.categories;
CREATE POLICY "categories_update_editor"
  ON public.categories
  FOR UPDATE
  TO authenticated
  USING (public.can_edit_content())
  WITH CHECK (public.can_edit_content());

DROP POLICY IF EXISTS "categories_delete_editor" ON public.categories;
CREATE POLICY "categories_delete_editor"
  ON public.categories
  FOR DELETE
  TO authenticated
  USING (public.can_edit_content());

-- 6.4 tags
DROP POLICY IF EXISTS "tags_select_public" ON public.tags;
CREATE POLICY "tags_select_public"
  ON public.tags
  FOR SELECT
  TO anon, authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "tags_insert_editor" ON public.tags;
CREATE POLICY "tags_insert_editor"
  ON public.tags
  FOR INSERT
  TO authenticated
  WITH CHECK (public.can_edit_content());

DROP POLICY IF EXISTS "tags_update_editor" ON public.tags;
CREATE POLICY "tags_update_editor"
  ON public.tags
  FOR UPDATE
  TO authenticated
  USING (public.can_edit_content())
  WITH CHECK (public.can_edit_content());

DROP POLICY IF EXISTS "tags_delete_editor" ON public.tags;
CREATE POLICY "tags_delete_editor"
  ON public.tags
  FOR DELETE
  TO authenticated
  USING (public.can_edit_content());

-- 6.5 places
DROP POLICY IF EXISTS "places_select_published_or_admin" ON public.places;
CREATE POLICY "places_select_published_or_admin"
  ON public.places
  FOR SELECT
  TO anon, authenticated
  USING (status = 'published' OR public.is_active_admin());

DROP POLICY IF EXISTS "places_insert_editor" ON public.places;
CREATE POLICY "places_insert_editor"
  ON public.places
  FOR INSERT
  TO authenticated
  WITH CHECK (public.can_edit_content());

DROP POLICY IF EXISTS "places_update_editor" ON public.places;
CREATE POLICY "places_update_editor"
  ON public.places
  FOR UPDATE
  TO authenticated
  USING (public.can_edit_content())
  WITH CHECK (public.can_edit_content());

DROP POLICY IF EXISTS "places_delete_editor" ON public.places;
CREATE POLICY "places_delete_editor"
  ON public.places
  FOR DELETE
  TO authenticated
  USING (public.can_edit_content());

-- 6.6 place_categories
DROP POLICY IF EXISTS "place_categories_select_published_or_admin" ON public.place_categories;
CREATE POLICY "place_categories_select_published_or_admin"
  ON public.place_categories
  FOR SELECT
  TO anon, authenticated
  USING (
    public.is_active_admin()
    OR EXISTS (
      SELECT 1 FROM public.places p
      WHERE p.id = place_categories.place_id
        AND p.status = 'published'
    )
  );

DROP POLICY IF EXISTS "place_categories_insert_editor" ON public.place_categories;
CREATE POLICY "place_categories_insert_editor"
  ON public.place_categories
  FOR INSERT
  TO authenticated
  WITH CHECK (public.can_edit_content());

DROP POLICY IF EXISTS "place_categories_delete_editor" ON public.place_categories;
CREATE POLICY "place_categories_delete_editor"
  ON public.place_categories
  FOR DELETE
  TO authenticated
  USING (public.can_edit_content());

-- 6.7 place_tags
DROP POLICY IF EXISTS "place_tags_select_published_or_admin" ON public.place_tags;
CREATE POLICY "place_tags_select_published_or_admin"
  ON public.place_tags
  FOR SELECT
  TO anon, authenticated
  USING (
    public.is_active_admin()
    OR EXISTS (
      SELECT 1 FROM public.places p
      WHERE p.id = place_tags.place_id
        AND p.status = 'published'
    )
  );

DROP POLICY IF EXISTS "place_tags_insert_editor" ON public.place_tags;
CREATE POLICY "place_tags_insert_editor"
  ON public.place_tags
  FOR INSERT
  TO authenticated
  WITH CHECK (public.can_edit_content());

DROP POLICY IF EXISTS "place_tags_delete_editor" ON public.place_tags;
CREATE POLICY "place_tags_delete_editor"
  ON public.place_tags
  FOR DELETE
  TO authenticated
  USING (public.can_edit_content());

-- 6.8 place_images
DROP POLICY IF EXISTS "place_images_select_published_or_admin" ON public.place_images;
CREATE POLICY "place_images_select_published_or_admin"
  ON public.place_images
  FOR SELECT
  TO anon, authenticated
  USING (
    public.is_active_admin()
    OR EXISTS (
      SELECT 1 FROM public.places p
      WHERE p.id = place_images.place_id
        AND p.status = 'published'
    )
  );

DROP POLICY IF EXISTS "place_images_insert_editor" ON public.place_images;
CREATE POLICY "place_images_insert_editor"
  ON public.place_images
  FOR INSERT
  TO authenticated
  WITH CHECK (public.can_edit_content());

DROP POLICY IF EXISTS "place_images_update_editor" ON public.place_images;
CREATE POLICY "place_images_update_editor"
  ON public.place_images
  FOR UPDATE
  TO authenticated
  USING (public.can_edit_content())
  WITH CHECK (public.can_edit_content());

DROP POLICY IF EXISTS "place_images_delete_editor" ON public.place_images;
CREATE POLICY "place_images_delete_editor"
  ON public.place_images
  FOR DELETE
  TO authenticated
  USING (public.can_edit_content());

-- 6.9 place_videos
DROP POLICY IF EXISTS "place_videos_select_published_or_admin" ON public.place_videos;
CREATE POLICY "place_videos_select_published_or_admin"
  ON public.place_videos
  FOR SELECT
  TO anon, authenticated
  USING (
    public.is_active_admin()
    OR (
      status = 'published'
      AND EXISTS (
        SELECT 1 FROM public.places p
        WHERE p.id = place_videos.place_id
          AND p.status = 'published'
      )
    )
  );

DROP POLICY IF EXISTS "place_videos_insert_editor" ON public.place_videos;
CREATE POLICY "place_videos_insert_editor"
  ON public.place_videos
  FOR INSERT
  TO authenticated
  WITH CHECK (public.can_edit_content());

DROP POLICY IF EXISTS "place_videos_update_editor" ON public.place_videos;
CREATE POLICY "place_videos_update_editor"
  ON public.place_videos
  FOR UPDATE
  TO authenticated
  USING (public.can_edit_content())
  WITH CHECK (public.can_edit_content());

DROP POLICY IF EXISTS "place_videos_delete_editor" ON public.place_videos;
CREATE POLICY "place_videos_delete_editor"
  ON public.place_videos
  FOR DELETE
  TO authenticated
  USING (public.can_edit_content());

-- 6.10 place_analytics (Public INSERT with validation; Admin-only SELECT)
DROP POLICY IF EXISTS "place_analytics_insert_public_valid" ON public.place_analytics;
CREATE POLICY "place_analytics_insert_public_valid"
  ON public.place_analytics
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    event_type IN ('place_impression', 'place_like', 'place_skip', 'place_open_map')
    AND (room_id IS NULL OR char_length(room_id) <= 64)
    AND (session_id IS NULL OR char_length(session_id) <= 128)
    AND (
      place_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.places p
        WHERE p.id = place_analytics.place_id
          AND p.status = 'published'
      )
    )
  );

DROP POLICY IF EXISTS "place_analytics_select_admin" ON public.place_analytics;
CREATE POLICY "place_analytics_select_admin"
  ON public.place_analytics
  FOR SELECT
  TO authenticated
  USING (public.is_active_admin());

DROP POLICY IF EXISTS "place_analytics_delete_super_admin" ON public.place_analytics;
CREATE POLICY "place_analytics_delete_super_admin"
  ON public.place_analytics
  FOR DELETE
  TO authenticated
  USING (public.is_super_admin());

-- ============================================================================
-- 7. SUPABASE STORAGE BUCKETS & POLICIES (`place-images`, `place-videos`)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'place-images',
    'place-images',
    TRUE,
    10485760, -- 10 MB per image
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']
  ),
  (
    'place-videos',
    'place-videos',
    TRUE,
    52428800, -- 50 MB per video
    ARRAY['video/mp4', 'video/webm']
  )
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Public read access for User Web App display
DROP POLICY IF EXISTS "chotkeo_storage_public_read" ON storage.objects;
CREATE POLICY "chotkeo_storage_public_read"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id IN ('place-images', 'place-videos'));

-- Only active super_admin / editor can upload, update, or delete assets
DROP POLICY IF EXISTS "chotkeo_storage_admin_insert" ON storage.objects;
CREATE POLICY "chotkeo_storage_admin_insert"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id IN ('place-images', 'place-videos')
    AND public.can_edit_content()
  );

DROP POLICY IF EXISTS "chotkeo_storage_admin_update" ON storage.objects;
CREATE POLICY "chotkeo_storage_admin_update"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id IN ('place-images', 'place-videos')
    AND public.can_edit_content()
  )
  WITH CHECK (
    bucket_id IN ('place-images', 'place-videos')
    AND public.can_edit_content()
  );

DROP POLICY IF EXISTS "chotkeo_storage_admin_delete" ON storage.objects;
CREATE POLICY "chotkeo_storage_admin_delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id IN ('place-images', 'place-videos')
    AND public.can_edit_content()
  );

-- ============================================================================
-- 8. INITIAL REFERENCE SEED DATA (Matches current Chốt Kèo presets)
-- ============================================================================

INSERT INTO public.areas (name, slug, description, display_order, is_active)
VALUES
  ('Gần KTX Khu A', 'gan-ktx-khu-a', 'Khu vực Làng Đại học & xung quanh KTX Khu A', 1, TRUE),
  ('Gần KTX Khu B', 'gan-ktx-khu-b', 'Khu vực xung quanh KTX Khu B ĐHQG', 2, TRUE),
  ('Dĩ An', 'di-an', 'Thành phố Dĩ An, Bình Dương', 3, TRUE),
  ('Quận 5', 'quan-5', 'Khu vực Chợ Lớn & Quận 5, TP.HCM', 4, TRUE),
  ('Quận 1', 'quan-1', 'Trung tâm Quận 1, TP.HCM', 5, TRUE),
  ('Đà Lạt', 'da-lat', 'Thành phố Đà Lạt, Lâm Đồng', 6, TRUE),
  ('Vũng Tàu', 'vung-tau', 'Thành phố biển Vũng Tàu', 7, TRUE),
  ('Quận 3', 'quan-3', 'Khu vực Quận 3, TP.HCM', 8, TRUE)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.categories (name, slug, description, display_order, is_active)
VALUES
  ('Ăn uống', 'an-uong', 'Quán ăn, ốc, lẩu, nướng, nhà hàng nhóm bạn', 1, TRUE),
  ('Cà phê', 'ca-phe', 'Cà phê sân vườn, rooftop, tiệm trà & bánh', 2, TRUE),
  ('Vui chơi', 'vui-choi', 'Boardgame, workshop, karaoke, hoạt động giải trí', 3, TRUE),
  ('Dã ngoại/khác', 'da-ngoai-khac', 'Picnic, glamping, camping, hoạt động ngoài trời', 4, TRUE)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.tags (name, slug)
VALUES
  ('Giá sinh viên', 'gia-sinh-vien'),
  ('Sân vườn', 'san-vuon'),
  ('Mở khuya', 'mo-khuya'),
  ('Rooftop', 'rooftop'),
  ('Boardgame', 'boardgame'),
  ('View đẹp', 'view-dep'),
  ('Nhóm đông', 'nhom-dong'),
  ('Máy lạnh', 'may-lanh'),
  ('Acoustic', 'acoustic'),
  ('BBQ', 'bbq')
ON CONFLICT (slug) DO NOTHING;

-- ============================================================================
-- 9. BOOTSTRAP FIRST SUPER ADMIN (Run manually AFTER creating your Auth user)
-- ============================================================================
-- Step 1: In Supabase Dashboard -> Authentication -> Users -> Add user
--         (enter your admin email & password, check "Auto Confirm User").
-- Step 2: Run the SQL below replacing '<YOUR_ADMIN_EMAIL>' with that email:
--
-- INSERT INTO public.admin_profiles (user_id, email, display_name, role, is_active)
-- SELECT id, email, 'Super Admin', 'super_admin', TRUE
-- FROM auth.users
-- WHERE email = '<YOUR_ADMIN_EMAIL>'
-- ON CONFLICT (user_id) DO UPDATE SET
--   role = 'super_admin',
--   is_active = TRUE;
-- ============================================================================
