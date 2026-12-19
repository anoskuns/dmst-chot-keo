-- ============================================================================
-- CHỐT KÈO — 3-TIER TAXONOMY & ADMIN-USER SYNC MIGRATION
-- File: supabase/migrations/003_taxonomy_3tier_and_place_sync.sql
-- Target: Run directly in Supabase SQL Editor (fully idempotent)
-- ============================================================================

-- 1. Extend public.categories with parent_id (2-level hierarchy) + synonyms
ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES public.categories(id) ON DELETE SET NULL;

ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS synonyms TEXT[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_categories_parent_id
  ON public.categories (parent_id, is_active, display_order);

-- 2. Extend public.tags with tag_group (3rd tier: group_size | budget | utility)
ALTER TABLE public.tags
  ADD COLUMN IF NOT EXISTS tag_group TEXT NOT NULL DEFAULT 'utility';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'tags_tag_group_check'
      AND conrelid = 'public.tags'::regclass
  ) THEN
    ALTER TABLE public.tags
      ADD CONSTRAINT tags_tag_group_check
      CHECK (tag_group IN ('group_size', 'budget', 'utility'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_tags_group
  ON public.tags (tag_group, name);

-- 3. Extend public.places with price_range, capacity_note, is_featured, search_keywords
ALTER TABLE public.places
  ADD COLUMN IF NOT EXISTS price_range TEXT NOT NULL DEFAULT '';

ALTER TABLE public.places
  ADD COLUMN IF NOT EXISTS capacity_note TEXT NOT NULL DEFAULT '';

ALTER TABLE public.places
  ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.places
  ADD COLUMN IF NOT EXISTS search_keywords TEXT NOT NULL DEFAULT '';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'places_price_range_check'
      AND conrelid = 'public.places'::regclass
  ) THEN
    ALTER TABLE public.places
      ADD CONSTRAINT places_price_range_check
      CHECK (price_range IN ('', 'duoi_50k', '50k_150k', '150k_300k', 'tren_300k'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_places_status_featured
  ON public.places (status, is_featured DESC, updated_at DESC);

-- ============================================================================
-- 4. SEED 3-TIER TAXONOMY (IDEMPOTENT)
-- ============================================================================

-- 4.1 Parent Categories (Tier 1)
INSERT INTO public.categories (name, slug, description, display_order, is_active, parent_id, synonyms)
VALUES
  ('Ăn uống', 'food', 'Lẩu, nướng, buffet, ăn vặt, cơm/món chính, nhậu, chay, trà sữa', 10, TRUE, NULL, ARRAY['an uong', 'an trua', 'an toi', 'an khuya', 'quan an', 'nha hang', 'am thuc']),
  ('Cà phê & Chilling', 'cafe_chill', 'Cafe học bài, rooftop, trà chiều, acoustic, không gian mở', 20, TRUE, NULL, ARRAY['ca phe', 'cafe', 'coffee', 'cf', 'chill', 'chilling']),
  ('Giải trí & Ca hát', 'entertainment', 'Karaoke, boardgame, bida, bowling, escape room, xem phim, thể thao', 30, TRUE, NULL, ARRAY['giai tri', 'vui choi', 'di choi', 'ca hat']),
  ('Workshop & Kỹ năng', 'workshop', 'Handmade, làm gốm, tô tượng, làm bánh, vẽ tranh, thư giãn', 40, TRUE, NULL, ARRAY['workshop', 'thu cong', 'ky nang', 'trai nghiem']),
  ('Dã ngoại & Đi xa', 'outdoor_trip', 'Picnic, camping, tham quan, sinh thái, homestay', 50, TRUE, NULL, ARRAY['da ngoai', 'di xa', 'du lich', 'ngoai troi'])
ON CONFLICT (slug) DO UPDATE
  SET synonyms = CASE WHEN array_length(public.categories.synonyms, 1) IS NULL THEN EXCLUDED.synonyms ELSE public.categories.synonyms END;

-- 4.2 Sub-Categories (Tier 2) linked to Parent Categories
WITH parents AS (
  SELECT id, slug FROM public.categories WHERE slug IN ('food', 'cafe_chill', 'entertainment', 'workshop', 'outdoor_trip')
)
INSERT INTO public.categories (name, slug, description, display_order, is_active, parent_id, synonyms)
SELECT v.name, v.slug, v.description, v.display_order, TRUE, p.id, v.synonyms
FROM (
  VALUES
    -- food
    ('Lẩu', 'lau', 'Lẩu bò, lẩu Thái, lẩu gà lá é, lẩu nấm, lẩu tokbokki', 101, 'food', ARRAY['lau', 'an lau', 'lau bo', 'lau thai', 'lau ga', 'lau nam', 'lau nuong', 'tokbokki', 'hotpot', 'haidilao', 'manwah', 'kichi']),
    ('Nướng / BBQ', 'nuong', 'Nướng ngói, nướng than hoa, BBQ Hàn/Nhật, xiên nướng', 102, 'food', ARRAY['nuong', 'an nuong', 'bbq', 'gogi', 'king bbq', 'nuong ngoi', 'nuong han', 'thit nuong']),
    ('Buffet', 'buffet', 'Buffet lẩu nướng, buffet hải sản, buffet chay', 103, 'food', ARRAY['buffet', 'an buffet', 'buffet nuong', 'buffet lau', 'buffet hai san']),
    ('Ăn vặt', 'an_vat', 'Bánh tráng, xiên bẩn, chè, ốc, đồ ăn vặt sinh viên', 104, 'food', ARRAY['an vat', 'banh trang', 'xien ban', 'che', 'oc', 'an oc', 'ha cao', 'kem', 'banh mi']),
    ('Cơm & Món chính', 'mon_chinh', 'Cơm tấm, bún đậu, bún bò, phở, mì cay, cơm văn phòng', 105, 'food', ARRAY['mon chinh', 'com', 'com tam', 'bun dau', 'bun bo', 'pho', 'mi cay', 'mi quang', 'hu tieu', 'pizza', 'ga ran', 'sushi', 'ramen']),
    ('Lai rai / Nhậu', 'lai_rai', 'Quán nhậu, bia craft, pub nhẹ, ốc lai rai tối muộn', 106, 'food', ARRAY['lai rai', 'nhau', 'di nhau', 'bia', 'uong bia', 'quan nhau', 'bia craft', 'pub']),
    ('Đồ chay', 'chay', 'Cơm chay, lẩu chay, buffet chay thanh đạm', 107, 'food', ARRAY['chay', 'an chay', 'com chay', 'lau chay', 'buffet chay']),
    ('Trà sữa & Đồ uống', 'tra_sua', 'Trà sữa, trà trái cây, matcha, nước ép, sinh tố', 108, 'food', ARRAY['tra sua', 'ts', 'uong tra sua', 'tra trai cay', 'matcha', 'sinh to', 'nuoc ep', 'pha che']),

    -- cafe_chill
    ('Cafe học bài / Làm việc', 'hoc_bai', 'Cafe yên tĩnh, nhiều ổ cắm, wifi mạnh, chạy deadline', 201, 'cafe_chill', ARRAY['hoc bai', 'chay deadline', 'hoc nhom', 'lam viec', 'cafe hoc bai', 'study', 'yen tinh']),
    ('Rooftop & View đẹp', 'rooftop_view', 'Quán sân thượng, view thành phố, ngắm hoàng hôn, sống ảo', 202, 'cafe_chill', ARRAY['rooftop', 'san thuong', 'view dep', 'hoang hon', 'song ao', 'check in']),
    ('Trà chiều & Bánh ngọt', 'tra_chieu', 'Tiệm bánh, trà chiều, dessert, cafe đẹp', 203, 'cafe_chill', ARRAY['tra chieu', 'banh ngot', 'bakery', 'dessert', 'tiem banh']),
    ('Acoustic / Live music', 'acoustic', 'Cafe nhạc sống, acoustic buổi tối, chill cùng bạn bè', 204, 'cafe_chill', ARRAY['acoustic', 'nhac song', 'live music', 'nghe nhac']),
    ('Không gian mở / Sân vườn', 'khong_gian_mo', 'Cafe sân vườn, thoáng mát, ngoài trời, nhiều cây xanh', 205, 'cafe_chill', ARRAY['san vuon', 'khong gian mo', 'ngoai troi', 'thoang mat']),

    -- entertainment
    ('Karaoke', 'karaoke', 'Phòng hát karaoke nhóm nhỏ đến nhóm đông', 301, 'entertainment', ARRAY['karaoke', 'hat ho', 'di hat', 'ka', 'hat karaoke']),
    ('Boardgame', 'boardgame', 'Cafe boardgame, ma sói, uno, mèo nổ, chơi nhóm', 302, 'entertainment', ARRAY['boardgame', 'board game', 'ma soi', 'uno', 'meo no', 'choi game']),
    ('Bida & Bowling', 'bida_bowling', 'CLB bida, bowling giải trí theo nhóm', 303, 'entertainment', ARRAY['bida', 'billiard', 'bowling', 'danh bida', 'choi bowling']),
    ('Escape Room', 'escape_room', 'Phòng thoát hiểm, giải đố kinh dị/trinh thám', 304, 'entertainment', ARRAY['escape room', 'thoat hiem', 'giai do', 'kinh di']),
    ('Xem phim', 'phim', 'Rạp chiếu phim, cafe phim riêng tư', 305, 'entertainment', ARRAY['xem phim', 'rap phim', 'cinema', 'cgv', 'lotte', 'cafe phim']),
    ('Thể thao / Vận động', 'the_thao', 'Cầu lông, pickleball, bóng đá mini, trượt băng, bắn cung', 306, 'entertainment', ARRAY['the thao', 'cau long', 'pickleball', 'bong da', 'ban cung', 'truot bang', 'leo nui']),

    -- workshop
    ('Handmade / Làm gốm / Tô tượng', 'handmade', 'Làm gốm, tô tượng, móc len, làm nhẫn, móc khóa', 401, 'workshop', ARRAY['handmade', 'lam gom', 'to tuong', 'tufting', 'moc len', 'lam nen']),
    ('Workshop ẩm thực / Làm bánh', 'am_thuc_workshop', 'Tự làm bánh kem, pha chế cocktail/cà phê, nấu ăn', 402, 'workshop', ARRAY['lam banh', 'pha che', 'nau an', 'workshop banh']),
    ('Sáng tạo / Vẽ tranh', 'sang_tao_ky_nang', 'Vẽ tranh canvas, vẽ màu nước, làm nước hoa, chụp photobooth', 403, 'workshop', ARRAY['ve tranh', 'canvas', 'nuoc hoa', 'photobooth', 'chup anh']),
    ('Thư giãn / Chăm sóc', 'thu_gian', 'Gội đầu dưỡng sinh, spa nhẹ, trà đạo, thiền', 404, 'workshop', ARRAY['thu gian', 'spa', 'goi dau', 'tra dao']),

    -- outdoor_trip
    ('Picnic / Camping', 'picnic_camping', 'Cắm trại, picnic công viên, bờ sông, glamping', 501, 'outdoor_trip', ARRAY['picnic', 'camping', 'cam trai', 'glamping', 'cong vien']),
    ('Tham quan / Bảo tàng', 'tham_quan', 'Bảo tàng, triển lãm nghệ thuật, di tích, đường sách', 502, 'outdoor_trip', ARRAY['tham quan', 'bao tang', 'trien lam', 'duong sach']),
    ('Khu du lịch sinh thái', 'sinh_thai', 'Khu sinh thái, câu cá, vườn trái cây, ngoại thành', 503, 'outdoor_trip', ARRAY['sinh thai', 'cau ca', 'ngoai thanh', 'vuon']),
    ('Homestay / Staycation', 'homestay', 'Homestay nhóm, villa cuối tuần, nghỉ dưỡng gần thành phố', 504, 'outdoor_trip', ARRAY['homestay', 'staycation', 'villa', 'nghi duong'])
) AS v(name, slug, description, display_order, parent_slug, synonyms)
JOIN parents p ON p.slug = v.parent_slug
ON CONFLICT (slug) DO UPDATE
  SET parent_id = COALESCE(public.categories.parent_id, EXCLUDED.parent_id),
      synonyms = CASE WHEN array_length(public.categories.synonyms, 1) IS NULL THEN EXCLUDED.synonyms ELSE public.categories.synonyms END;

-- 4.3 Context Tags (Tier 3) grouped into group_size / budget / utility
INSERT INTO public.tags (name, slug, tag_group)
VALUES
  ('Nhóm nhỏ (2-4 người)', 'nhom_nho', 'group_size'),
  ('Nhóm vừa (5-10 người)', 'nhom_vua', 'group_size'),
  ('Nhóm đông (10+ người)', 'nhom_dong', 'group_size'),
  ('Có phòng riêng', 'phong_rieng', 'group_size'),
  ('Dưới 50k', 'duoi_50k', 'budget'),
  ('50k - 150k', '50k_150k', 'budget'),
  ('150k - 300k', '150k_300k', 'budget'),
  ('Trên 300k', 'tren_300k', 'budget'),
  ('Giá sinh viên', 'gia_sv', 'utility'),
  ('Mở khuya', 'mo_khuya', 'utility'),
  ('Gửi xe rộng', 'gui_xe', 'utility'),
  ('Nên đặt bàn trước', 'dat_ban_truoc', 'utility'),
  ('Ít ồn / Yên tĩnh', 'it_on', 'utility'),
  ('Gần Bus / Metro', 'gan_bus_metro', 'utility')
ON CONFLICT (slug) DO UPDATE
  SET tag_group = EXCLUDED.tag_group;

-- 4.4 Backfill search_keywords for existing places where empty
UPDATE public.places
SET search_keywords = lower(trim(concat_ws(' ', name, address, short_description, description)))
WHERE search_keywords = '';
