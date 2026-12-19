-- ============================================================================
-- CHỐT KÈO — CLEANUP LEGACY DUPLICATE CATEGORIES & AUTO-BACKFILL SUB-CATEGORIES
-- File: supabase/migrations/004_cleanup_legacy_categories_and_backfill.sql
-- Target: Run in Supabase SQL Editor (after migration 003). Fully idempotent.
-- ============================================================================

-- 1. Remap existing places from the 4 legacy flat categories (migration 001)
--    to the new Tier-1 parent categories (migration 003) without losing links.
INSERT INTO public.place_categories (place_id, category_id)
SELECT DISTINCT pc.place_id, new_cat.id
FROM public.place_categories pc
JOIN public.categories old_cat ON old_cat.id = pc.category_id
JOIN public.categories new_cat ON (
  (old_cat.slug = 'an-uong' AND new_cat.slug = 'food') OR
  (old_cat.slug = 'ca-phe' AND new_cat.slug = 'cafe_chill') OR
  (old_cat.slug = 'vui-choi' AND new_cat.slug = 'entertainment') OR
  (old_cat.slug = 'da-ngoai-khac' AND new_cat.slug = 'outdoor_trip')
)
ON CONFLICT (place_id, category_id) DO NOTHING;

-- 2. Auto-backfill Tier-2 sub-categories for already-created places based on
--    name, short_description, description, and search_keywords (Vietnamese-safe).
WITH place_text AS (
  SELECT
    p.id AS place_id,
    lower(concat_ws(' ', p.name, p.short_description, p.description, p.search_keywords)) AS txt
  FROM public.places p
),
matched_subs(place_id, sub_slug) AS (
  SELECT pt.place_id, v.sub_slug
  FROM place_text pt
  JOIN (
    VALUES
      -- food
      ('lau', '(lẩu|lau|hotpot|haidilao|manwah|kichi|tokbokki|dokki|spicy box)'),
      ('nuong', '(nướng|nuong|bbq|gogi|king bbq|thịt nướng|xien nuong)'),
      ('buffet', '(buffet|búp phê)'),
      ('an_vat', '(ăn vặt|an vat|bánh tráng|banh trang|xiên|xien|chè|che\b|ốc\b|há cảo|ha cao|kem\b|bánh mì|banh mi)'),
      ('mon_chinh', '(cơm tấm|com tam|bún đậu|bun dau|bún bò|bun bo|phở|pho\b|mì cay|mi cay|mỳ cay|hủ tiếu|hu tieu|pizza|gà rán|ga ran|sushi|ramen|tokbokki|hàn quốc|han quoc|cơm\b)'),
      ('lai_rai', '(nhậu|nhau|bia\b|pub\b|lai rai|cocktail|bar\b)'),
      ('chay', '(chay\b|ăn chay|cơm chay|lẩu chay)'),
      ('tra_sua', '(trà sữa|tra sua|matcha|trà trái cây|tra trai cay|sinh tố|sinh to|nước ép|nuoc ep|mixue|gongcha|koithe|phúc long|katinat|highlands|cheese coffee)'),

      -- cafe_chill
      ('hoc_bai', '(học bài|hoc bai|chạy deadline|deadline|làm việc|lam viec|yên tĩnh|yen tinh|ổ cắm|study|workspace)'),
      ('rooftop_view', '(rooftop|sân thượng|san thuong|view đẹp|view dep|hoàng hôn|hoang hon|sống ảo|check.?in)'),
      ('tra_chieu', '(trà chiều|tra chieu|bánh ngọt|banh ngot|bakery|dessert|tiệm bánh|patisserie)'),
      ('acoustic', '(acoustic|nhạc sống|nhac song|live music)'),
      ('khong_gian_mo', '(sân vườn|san vuon|không gian mở|khong gian mo|ngoài trời|ngoai troi|nhiều cây)'),

      -- entertainment
      ('karaoke', '(karaoke|hát hò|ca hát|icool|nNice)'),
      ('boardgame', '(boardgame|board game|ma sói|ma soi|uno\b|mèo nổ)'),
      ('bida_bowling', '(bida|billiard|bowling)'),
      ('escape_room', '(escape room|thoát hiểm|thoat hiem|giải đố|kinh dị)'),
      ('phim', '(xem phim|rạp phim|cinema|cgv|lotte cinema|galaxy|cafe phim)'),
      ('the_thao', '(cầu lông|cau long|pickleball|bóng đá|bong da|bắn cung|ban cung|trượt băng|leo núi|bơi)'),

      -- workshop
      ('handmade', '(handmade|làm gốm|lam gom|tô tượng|to tuong|tufting|móc len|làm nến|làm nhẫn)'),
      ('am_thuc_workshop', '(làm bánh|lam banh|pha chế|nấu ăn)'),
      ('sang_tao_ky_nang', '(vẽ tranh|ve tranh|canvas|nước hoa|photobooth|chụp ảnh)'),
      ('thu_gian', '(spa\b|gội đầu|dưỡng sinh|trà đạo|massage)'),

      -- outdoor_trip
      ('picnic_camping', '(picnic|camping|cắm trại|cam trai|glamping|công viên)'),
      ('tham_quan', '(bảo tàng|bao tang|triển lãm|trien lam|đường sách|duong sach|tham quan)'),
      ('sinh_thai', '(sinh thái|sinh thai|câu cá|cau ca|vườn trái cây|ngoại thành)'),
      ('homestay', '(homestay|staycation|villa|nghỉ dưỡng|nghi duong)')
  ) AS v(sub_slug, pattern)
    ON pt.txt ~* v.pattern
)
INSERT INTO public.place_categories (place_id, category_id)
SELECT DISTINCT ms.place_id, c.id
FROM matched_subs ms
JOIN public.categories c ON c.slug = ms.sub_slug
ON CONFLICT (place_id, category_id) DO NOTHING;

-- 3. Ensure every place that now has a Tier-2 sub-category also has its Tier-1 parent linked.
INSERT INTO public.place_categories (place_id, category_id)
SELECT DISTINCT pc.place_id, sub_cat.parent_id
FROM public.place_categories pc
JOIN public.categories sub_cat ON sub_cat.id = pc.category_id
WHERE sub_cat.parent_id IS NOT NULL
ON CONFLICT (place_id, category_id) DO NOTHING;

-- 4. Delete the 4 obsolete duplicate flat categories from migration 001
--    (place_categories links were already remapped in step 1).
DELETE FROM public.place_categories
WHERE category_id IN (
  SELECT id FROM public.categories
  WHERE slug IN ('an-uong', 'ca-phe', 'vui-choi', 'da-ngoai-khac')
    AND parent_id IS NULL
);

DELETE FROM public.categories
WHERE slug IN ('an-uong', 'ca-phe', 'vui-choi', 'da-ngoai-khac')
  AND parent_id IS NULL;

-- 5. Refresh search_keywords on places so newly mapped categories stay searchable
UPDATE public.places
SET search_keywords = lower(trim(concat_ws(' ', name, address, short_description, description)))
WHERE search_keywords = '' OR search_keywords IS NULL;
