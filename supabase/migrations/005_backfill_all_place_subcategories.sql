-- ============================================================================
-- CHỐT KÈO — SPLIT "CƠM & MÓN CHÍNH" INTO SPECIFIC DISH SUB-CATEGORIES
--            & BACKFILL ALL EXISTING PLACES ACCURATELY
-- File: supabase/migrations/005_backfill_all_place_subcategories.sql
-- Target: Run directly in Supabase SQL Editor (fully idempotent).
-- ============================================================================

-- 1. Insert the 6 clear, specific Tier-2 sub-categories under 'food' (Ăn uống)
WITH food_parent AS (
  SELECT id FROM public.categories WHERE slug = 'food' LIMIT 1
)
INSERT INTO public.categories (name, slug, description, display_order, is_active, parent_id, synonyms)
SELECT v.name, v.slug, v.description, v.display_order, TRUE, fp.id, v.synonyms
FROM (
  VALUES
    ('Cơm / Cơm gà', 'com_ga', 'Cơm gà xối mỡ, cơm tấm, cơm chiên, cơm gia đình', 105, ARRAY['com', 'com ga', 'com ga xoi mo', 'com tam', 'com chien', 'com van phong']),
    ('Bún / Phở / Bánh canh', 'bun_pho_banh_canh', 'Bún bò, bún mắm, phở, bánh canh cua, hủ tiếu, mì cay', 106, ARRAY['bun', 'bun bo', 'bun mam', 'bun dau', 'pho', 'banh canh', 'banh canh cua', 'hu tieu', 'mi cay', 'mi quang']),
    ('Bánh cuốn / Dimsum', 'banh_cuon_dimsum', 'Bánh cuốn Hong Kong/Quảng Đông, dimsum, há cảo, điểm tâm', 107, ARRAY['banh cuon', 'dimsum', 'ha cao', 'diem tam', 'hong kong', 'quang dong']),
    ('Xôi / Bánh mì', 'xoi_banh_mi', 'Xôi gà, xôi bò, bánh mì chảo, bánh mì truyền thống', 108, ARRAY['xoi', 'xoi ga', 'xoi bo', 'banh mi', 'banh mi chao']),
    ('Bít tết / Món Âu', 'mon_au_bit_tet', 'Bít tết, steak, pizza, mì Ý, món Âu', 109, ARRAY['bit tet', 'steak', 'pizza', 'mi y', 'pasta', 'mon au']),
    ('Món Thái / Hàn / Nhật', 'mon_thai_han_nhat', 'Món Thái, Hàn Quốc, gà rán, tokbokki, sushi, ramen', 110, ARRAY['mon thai', 'thai', 'han quoc', 'ga ran', 'tokbokki', 'sushi', 'ramen'])
) AS v(name, slug, description, display_order, synonyms)
CROSS JOIN food_parent fp
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name,
      description = EXCLUDED.description,
      parent_id = EXCLUDED.parent_id,
      synonyms = EXCLUDED.synonyms,
      is_active = TRUE;

-- 2. Fix missing/misassigned parent categories for Êm Coffee & AMERICANO COFFEE
INSERT INTO public.place_categories (place_id, category_id)
SELECT p.id, c.id
FROM public.places p
JOIN public.categories c ON c.slug = 'cafe_chill'
WHERE p.name IN ('Êm Coffee', 'AMERICANO COFFEE - 158 đường số 9')
ON CONFLICT (place_id, category_id) DO NOTHING;

-- 3. Remove the overly broad 'mon_chinh' link from places that are now accurately mapped below
DELETE FROM public.place_categories pc
USING public.categories c
WHERE pc.category_id = c.id
  AND c.slug = 'mon_chinh';

-- 4. Map EVERY existing place accurately to its specific Tier-2 sub-category
WITH mapping(place_name, sub_slug) AS (
  VALUES
    -- Cơm / Cơm gà
    ('Cơm gà xối mỡ Minh Ký', 'com_ga'),
    ('De Tham Restaurant', 'com_ga'),
    ('Phong vị 24h', 'com_ga'),
    ('Tiệm ăn Đà Lạt Phố - Restaurant', 'com_ga'),
    ('Xóm chợ cũ Restaurant', 'com_ga'),
    ('Thiên Cảnh Viên', 'com_ga'),

    -- Bún / Phở / Bánh canh / Hủ tiếu
    ('Bánh Canh Cua 14', 'bun_pho_banh_canh'),
    ('Bún bò Thảo', 'bun_pho_banh_canh'),
    ('Bún mắm Phượng', 'bun_pho_banh_canh'),
    ('Hoàng Ty Thủ Đức', 'bun_pho_banh_canh'),
    ('Hủ tiếu 76', 'bun_pho_banh_canh'),
    ('Phở Thảo', 'bun_pho_banh_canh'),

    -- Bánh cuốn / Dimsum / Điểm tâm / Há cảo
    ('Bánh Cuốn Hong Kong', 'banh_cuon_dimsum'),
    ('Bánh Cuốn Quảng Đông Lư Gia', 'banh_cuon_dimsum'),
    ('Điểm tâm 259 Hồng Bàng', 'banh_cuon_dimsum'),
    ('Dimsum Bà (Grandma)', 'banh_cuon_dimsum'),
    ('Há Cảo KIỀU KÝ', 'banh_cuon_dimsum'),
    ('Demon Kitchen Tai Pai Dong (大排檔)', 'banh_cuon_dimsum'),
    ('Demon Kitchen Tai Pai Dong (大排檔)', 'lai_rai'),

    -- Xôi / Bánh mì
    ('Ômai - Xôi Gà, Xôi Bò Malay', 'xoi_banh_mi'),
    ('Bánh Mì Chảo Anh Mập - Bò kho - Mì ý', 'xoi_banh_mi'),

    -- Bít tết / Món Âu
    ('Bít tết hẻm 36 Trần Hưng Đạo', 'mon_au_bit_tet'),
    ('Steak Bin & Pizza - Tam Hà Thủ Đức', 'mon_au_bit_tet'),
    ('Bánh Mì Chảo Anh Mập - Bò kho - Mì ý', 'mon_au_bit_tet'),

    -- Món Thái / Hàn / Nhật / Gà rán
    ('Happy Thai Thủ Đức-Món Thái Ngon Tuyệt', 'mon_thai_han_nhat'),
    ('Quán ăn Hàn Quốc Kokoria', 'mon_thai_han_nhat'),
    ('Tiệm gà rán Bum Ggomi', 'mon_thai_han_nhat'),
    ('Tiệm gà rán Jimama', 'mon_thai_han_nhat'),

    -- Ăn vặt / Tráng miệng
    ('Bánh xèo - bánh khọt', 'an_vat'),
    ('Bột Chiên Hai Chị Em', 'an_vat'),
    ('Súp cua A Lầy', 'an_vat'),
    ('Tàu hủ đá Đậu Đậu', 'an_vat'),
    ('Tàu Hủ Đá Đậu Đậu - Chợ Thủ Đức', 'an_vat'),

    -- Cà phê & Chilling
    ('AMERICANO COFFEE - 158 đường số 9', 'hoc_bai'),
    ('Êm Coffee', 'hoc_bai'),
    ('Là Home Café', 'khong_gian_mo'),
    ('Lặng Coffee', 'khong_gian_mo'),
    ('Oikos Home Cafe', 'khong_gian_mo'),
    ('PaMi Coffee & Tea Dĩ An', 'hoc_bai'),
    ('PaMi Coffee & Tea Dĩ An', 'tra_sua'),
    ('Quán Cà Phê Má Nghĩa', 'khong_gian_mo'),
    ('SENSE TEA', 'tra_chieu'),
    ('SENSE TEA', 'tra_sua'),
    ('September Saigon Cafe & Cake', 'tra_chieu'),
    ('Shiori Coffee', 'hoc_bai'),
    ('Suối Mộc Garden', 'khong_gian_mo'),
    ('TAN Cà Phê', 'hoc_bai'),
    ('The Convoy', 'rooftop_view'),
    ('Thương Coffee and Tea', 'hoc_bai'),
    ('Tiệm cà phê Coffena', 'hoc_bai'),
    ('Tiệm Cà Phê Yumi Sol', 'khong_gian_mo'),
    ('Tiệm Cafe MÌNH ƠI!', 'khong_gian_mo'),

    -- Giải trí / Dã ngoại
    ('Teen Music Box', 'karaoke'),
    ('Thiên Cảnh Viên', 'sinh_thai')
)
INSERT INTO public.place_categories (place_id, category_id)
SELECT p.id, c.id
FROM mapping m
JOIN public.places p ON lower(trim(p.name)) = lower(trim(m.place_name))
JOIN public.categories c ON c.slug = m.sub_slug
ON CONFLICT (place_id, category_id) DO NOTHING;

-- 5. Delete the obsolete generic 'mon_chinh' category so users only see specific dish groups
DELETE FROM public.categories WHERE slug = 'mon_chinh';

-- 6. Ensure every place with a Tier-2 sub-category also has its Tier-1 parent linked
INSERT INTO public.place_categories (place_id, category_id)
SELECT DISTINCT pc.place_id, sub_cat.parent_id
FROM public.place_categories pc
JOIN public.categories sub_cat ON sub_cat.id = pc.category_id
WHERE sub_cat.parent_id IS NOT NULL
ON CONFLICT (place_id, category_id) DO NOTHING;

-- 7. Remove wrong parent 'food' from AMERICANO COFFEE
DELETE FROM public.place_categories pc
USING public.places p, public.categories c
WHERE pc.place_id = p.id
  AND pc.category_id = c.id
  AND p.name = 'AMERICANO COFFEE - 158 đường số 9'
  AND c.slug = 'food';

-- 8. Assign missing area for 'Lẩu chay Hoằng Đạt 2 Cơ sở 3' if an area matches
UPDATE public.places p
SET area_id = (
  SELECT id FROM public.areas
  WHERE slug IN ('thu-duc', 'thu_duc', 'gan-ktx-khu-b', 'lang-dai-hoc')
     OR lower(name) LIKE '%thủ đức%'
  ORDER BY display_order ASC
  LIMIT 1
)
WHERE p.name = 'Lẩu chay Hoằng Đạt 2 Cơ sở 3'
  AND p.area_id IS NULL;
