export type PriceRangeCode = 'duoi_50k' | '50k_150k' | '150k_300k' | 'tren_300k';
export type TagGroupCode = 'group_size' | 'budget' | 'utility';

export interface TaxonomyAreaOption {
  slug: string;
  label: string;
  synonyms: string[];
}

export interface TaxonomySubCategory {
  slug: string;
  label: string;
  parentSlug: string;
  synonyms: string[];
}

export interface TaxonomyParentCategory {
  slug: string;
  label: string;
  synonyms: string[];
  subCategories: TaxonomySubCategory[];
}

export interface TaxonomyTagGroup {
  group: TagGroupCode;
  label: string;
  tags: Array<{ slug: string; label: string }>;
}

export function normalizeVietnameseText(text: string): string {
  return (text || '')
    .trim()
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s/_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const AREA_OPTIONS: TaxonomyAreaOption[] = [
  {
    slug: 'lang_dh',
    label: 'Làng ĐH (KTX Khu A - B)',
    synonyms: ['lang dh', 'lang dai hoc', 'ktx', 'khu a', 'khu b', 'suoi tien', 'linh trung', 'dong hoa'],
  },
  {
    slug: 'thu_duc',
    label: 'Thủ Đức / Lân cận',
    synonyms: ['thu duc', 'tp thu duc', 'vo van ngan', 'pham van dong', 'gigamall', 'hiep binh', 'linh tay', 'linh chieu', 'quan 9', 'q9', 'quan 2', 'q2', 'thao dien'],
  },
  {
    slug: 'trung_tam',
    label: 'Trung tâm (Q1, Q3, Bình Thạnh)',
    synonyms: ['trung tam', 'quan 1', 'q1', 'quan 3', 'q3', 'binh thanh', 'phu nhuan', 'quan 10', 'q10', 'quan 5', 'q5', 'sai gon', 'tphcm'],
  },
];

export const CATEGORY_OPTIONS: TaxonomyParentCategory[] = [
  {
    slug: 'food',
    label: 'Ăn uống',
    synonyms: ['an uong', 'an trua', 'an toi', 'an khuya', 'quan an', 'nha hang', 'am thuc'],
    subCategories: [
      {
        slug: 'lau',
        label: 'Lẩu',
        parentSlug: 'food',
        synonyms: ['lau', 'an lau', 'lau bo', 'lau thai', 'lau ga', 'lau nam', 'tokbokki', 'hotpot', 'haidilao', 'manwah', 'kichi'],
      },
      {
        slug: 'nuong',
        label: 'Nướng / BBQ',
        parentSlug: 'food',
        synonyms: ['nuong', 'an nuong', 'bbq', 'gogi', 'king bbq', 'nuong ngoi', 'nuong han', 'thit nuong'],
      },
      {
        slug: 'buffet',
        label: 'Buffet',
        parentSlug: 'food',
        synonyms: ['buffet', 'an buffet', 'buffet nuong', 'buffet lau', 'buffet hai san'],
      },
      {
        slug: 'an_vat',
        label: 'Ăn vặt',
        parentSlug: 'food',
        synonyms: ['an vat', 'banh trang', 'xien ban', 'che', 'oc', 'an oc', 'ha cao', 'kem', 'banh mi'],
      },
      {
        slug: 'com_ga',
        label: 'Cơm / Cơm gà',
        parentSlug: 'food',
        synonyms: ['com', 'com ga', 'com ga xoi mo', 'com tam', 'com chien', 'com van phong'],
      },
      {
        slug: 'bun_pho_banh_canh',
        label: 'Bún / Phở / Bánh canh',
        parentSlug: 'food',
        synonyms: ['bun', 'bun bo', 'bun mam', 'bun dau', 'pho', 'banh canh', 'banh canh cua', 'hu tieu', 'mi cay', 'mi quang'],
      },
      {
        slug: 'banh_cuon_dimsum',
        label: 'Bánh cuốn / Dimsum',
        parentSlug: 'food',
        synonyms: ['banh cuon', 'dimsum', 'ha cao', 'diem tam', 'hong kong', 'quang dong'],
      },
      {
        slug: 'xoi_banh_mi',
        label: 'Xôi / Bánh mì',
        parentSlug: 'food',
        synonyms: ['xoi', 'xoi ga', 'xoi bo', 'banh mi', 'banh mi chao'],
      },
      {
        slug: 'mon_au_bit_tet',
        label: 'Bít tết / Món Âu',
        parentSlug: 'food',
        synonyms: ['bit tet', 'steak', 'pizza', 'mi y', 'pasta', 'mon au'],
      },
      {
        slug: 'mon_thai_han_nhat',
        label: 'Món Thái / Hàn / Nhật',
        parentSlug: 'food',
        synonyms: ['mon thai', 'thai', 'han quoc', 'ga ran', 'tokbokki', 'sushi', 'ramen'],
      },
      {
        slug: 'lai_rai',
        label: 'Lai rai / Nhậu',
        parentSlug: 'food',
        synonyms: ['lai rai', 'nhau', 'di nhau', 'bia', 'uong bia', 'quan nhau', 'bia craft', 'pub'],
      },
      {
        slug: 'chay',
        label: 'Đồ chay',
        parentSlug: 'food',
        synonyms: ['chay', 'an chay', 'com chay', 'lau chay', 'buffet chay'],
      },
      {
        slug: 'tra_sua',
        label: 'Trà sữa & Đồ uống',
        parentSlug: 'food',
        synonyms: ['tra sua', 'uong tra sua', 'tra trai cay', 'matcha', 'sinh to', 'nuoc ep'],
      },
    ],
  },
  {
    slug: 'cafe_chill',
    label: 'Cà phê & Chilling',
    synonyms: ['ca phe', 'cafe', 'coffee', 'cf', 'chill', 'chilling'],
    subCategories: [
      {
        slug: 'hoc_bai',
        label: 'Cafe học bài / Làm việc',
        parentSlug: 'cafe_chill',
        synonyms: ['hoc bai', 'chay deadline', 'hoc nhom', 'lam viec', 'cafe hoc bai', 'study', 'yen tinh'],
      },
      {
        slug: 'rooftop_view',
        label: 'Rooftop & View đẹp',
        parentSlug: 'cafe_chill',
        synonyms: ['rooftop', 'san thuong', 'view dep', 'hoang hon', 'song ao', 'check in'],
      },
      {
        slug: 'tra_chieu',
        label: 'Trà chiều & Bánh ngọt',
        parentSlug: 'cafe_chill',
        synonyms: ['tra chieu', 'banh ngot', 'bakery', 'dessert', 'tiem banh'],
      },
      {
        slug: 'acoustic',
        label: 'Acoustic / Live music',
        parentSlug: 'cafe_chill',
        synonyms: ['acoustic', 'nhac song', 'live music', 'nghe nhac'],
      },
      {
        slug: 'khong_gian_mo',
        label: 'Không gian mở / Sân vườn',
        parentSlug: 'cafe_chill',
        synonyms: ['san vuon', 'khong gian mo', 'ngoai troi', 'thoang mat'],
      },
    ],
  },
  {
    slug: 'entertainment',
    label: 'Giải trí & Ca hát',
    synonyms: ['giai tri', 'vui choi', 'di choi', 'ca hat'],
    subCategories: [
      {
        slug: 'karaoke',
        label: 'Karaoke',
        parentSlug: 'entertainment',
        synonyms: ['karaoke', 'hat ho', 'di hat', 'hat karaoke'],
      },
      {
        slug: 'boardgame',
        label: 'Boardgame',
        parentSlug: 'entertainment',
        synonyms: ['boardgame', 'board game', 'ma soi', 'uno', 'meo no'],
      },
      {
        slug: 'bida_bowling',
        label: 'Bida & Bowling',
        parentSlug: 'entertainment',
        synonyms: ['bida', 'billiard', 'bowling', 'danh bida', 'choi bowling'],
      },
      {
        slug: 'escape_room',
        label: 'Escape Room',
        parentSlug: 'entertainment',
        synonyms: ['escape room', 'thoat hiem', 'giai do', 'kinh di'],
      },
      {
        slug: 'phim',
        label: 'Xem phim',
        parentSlug: 'entertainment',
        synonyms: ['xem phim', 'rap phim', 'cinema', 'cgv', 'lotte', 'cafe phim'],
      },
      {
        slug: 'the_thao',
        label: 'Thể thao / Vận động',
        parentSlug: 'entertainment',
        synonyms: ['the thao', 'cau long', 'pickleball', 'bong da', 'ban cung', 'truot bang', 'leo nui'],
      },
    ],
  },
  {
    slug: 'workshop',
    label: 'Workshop & Kỹ năng',
    synonyms: ['workshop', 'thu cong', 'ky nang', 'trai nghiem'],
    subCategories: [
      {
        slug: 'handmade',
        label: 'Handmade / Làm gốm / Tô tượng',
        parentSlug: 'workshop',
        synonyms: ['handmade', 'lam gom', 'to tuong', 'tufting', 'moc len', 'lam nen'],
      },
      {
        slug: 'am_thuc_workshop',
        label: 'Workshop ẩm thực / Làm bánh',
        parentSlug: 'workshop',
        synonyms: ['lam banh', 'pha che', 'nau an', 'workshop banh'],
      },
      {
        slug: 'sang_tao_ky_nang',
        label: 'Sáng tạo / Vẽ tranh',
        parentSlug: 'workshop',
        synonyms: ['ve tranh', 'canvas', 'nuoc hoa', 'photobooth', 'chup anh'],
      },
      {
        slug: 'thu_gian',
        label: 'Thư giãn / Chăm sóc',
        parentSlug: 'workshop',
        synonyms: ['thu gian', 'spa', 'goi dau', 'tra dao'],
      },
    ],
  },
  {
    slug: 'outdoor_trip',
    label: 'Dã ngoại & Đi xa',
    synonyms: ['da ngoai', 'di xa', 'du lich', 'ngoai troi'],
    subCategories: [
      {
        slug: 'picnic_camping',
        label: 'Picnic / Camping',
        parentSlug: 'outdoor_trip',
        synonyms: ['picnic', 'camping', 'cam trai', 'glamping', 'cong vien'],
      },
      {
        slug: 'tham_quan',
        label: 'Tham quan / Bảo tàng',
        parentSlug: 'outdoor_trip',
        synonyms: ['tham quan', 'bao tang', 'trien lam', 'duong sach'],
      },
      {
        slug: 'sinh_thai',
        label: 'Khu du lịch sinh thái',
        parentSlug: 'outdoor_trip',
        synonyms: ['sinh thai', 'cau ca', 'ngoai thanh', 'vuon'],
      },
      {
        slug: 'homestay',
        label: 'Homestay / Staycation',
        parentSlug: 'outdoor_trip',
        synonyms: ['homestay', 'staycation', 'villa', 'nghi duong'],
      },
    ],
  },
];

export const CONTEXT_TAG_GROUPS: TaxonomyTagGroup[] = [
  {
    group: 'group_size',
    label: 'Quy mô nhóm',
    tags: [
      { slug: 'nhom_nho', label: 'Nhóm nhỏ (2-4 người)' },
      { slug: 'nhom_vua', label: 'Nhóm vừa (5-10 người)' },
      { slug: 'nhom_dong', label: 'Nhóm đông (10+ người)' },
      { slug: 'phong_rieng', label: 'Có phòng riêng' },
    ],
  },
  {
    group: 'budget',
    label: 'Ngân sách',
    tags: [
      { slug: 'duoi_50k', label: 'Dưới 50k' },
      { slug: '50k_150k', label: '50k - 150k' },
      { slug: '150k_300k', label: '150k - 300k' },
      { slug: 'tren_300k', label: 'Trên 300k' },
    ],
  },
  {
    group: 'utility',
    label: 'Tiện ích',
    tags: [
      { slug: 'gia_sv', label: 'Giá sinh viên' },
      { slug: 'mo_khuya', label: 'Mở khuya' },
      { slug: 'gui_xe', label: 'Gửi xe rộng' },
      { slug: 'dat_ban_truoc', label: 'Nên đặt bàn trước' },
      { slug: 'it_on', label: 'Ít ồn / Yên tĩnh' },
      { slug: 'gan_bus_metro', label: 'Gần Bus / Metro' },
    ],
  },
];

export const PRICE_RANGE_OPTIONS: Array<{ code: PriceRangeCode; label: string }> = [
  { code: 'duoi_50k', label: 'Dưới 50k' },
  { code: '50k_150k', label: '50k – 150k' },
  { code: '150k_300k', label: '150k – 300k' },
  { code: 'tren_300k', label: 'Trên 300k' },
];

export const TAG_GROUP_LABELS: Record<TagGroupCode, string> = {
  group_size: 'Quy mô nhóm',
  budget: 'Ngân sách',
  utility: 'Tiện ích',
};

export const ALL_SUB_CATEGORIES: TaxonomySubCategory[] = CATEGORY_OPTIONS.flatMap(
  (parent) => parent.subCategories
);

export const SYNONYM_MAP: Record<string, string[]> = (() => {
  const map: Record<string, string[]> = {};
  for (const area of AREA_OPTIONS) {
    map[area.slug] = area.synonyms;
  }
  for (const parent of CATEGORY_OPTIONS) {
    map[parent.slug] = parent.synonyms;
    for (const sub of parent.subCategories) {
      map[sub.slug] = sub.synonyms;
    }
  }
  map.nhom_nho = ['nhom nho', '2 nguoi', '3 nguoi', '4 nguoi', 'hen ho'];
  map.nhom_vua = ['nhom vua', '5 nguoi', '6 nguoi', '8 nguoi', '10 nguoi'];
  map.nhom_dong = ['nhom dong', '15 nguoi', '20 nguoi', 'ban dai', 'tiec', 'lien hoan', 'sinh nhat'];
  map.phong_rieng = ['phong rieng', 'rieng tu', 'private'];
  map.gia_sv = ['gia sv', 'gia sinh vien', 'sinh vien', 'gia re', 'binh dan'];
  map.mo_khuya = ['mo khuya', 'an dem', '24h', '24 7', 'xuyen dem'];
  map.gui_xe = ['gui xe', 'bai xe', 'de xe'];
  map.dat_ban_truoc = ['dat ban', 'booking', 'book truoc'];
  map.it_on = ['it on', 'yen tinh', 'quiet'];
  map.gan_bus_metro = ['gan bus', 'metro', 'xe buyt'];
  return map;
})();

export function getAreaLabel(slugOrName: string): string {
  const found = AREA_OPTIONS.find(
    (a) => a.slug === slugOrName || normalizeVietnameseText(a.label) === normalizeVietnameseText(slugOrName)
  );
  return found ? found.label : slugOrName;
}

export function getCategoryLabel(slugOrName: string): string {
  const norm = normalizeVietnameseText(slugOrName);
  const parent = CATEGORY_OPTIONS.find(
    (c) => c.slug === slugOrName || normalizeVietnameseText(c.label) === norm
  );
  if (parent) return parent.label;
  const sub = ALL_SUB_CATEGORIES.find(
    (s) => s.slug === slugOrName || normalizeVietnameseText(s.label) === norm
  );
  return sub ? sub.label : slugOrName;
}

export function getTagLabel(slugOrName: string): string {
  for (const grp of CONTEXT_TAG_GROUPS) {
    const found = grp.tags.find(
      (t) => t.slug === slugOrName || normalizeVietnameseText(t.label) === normalizeVietnameseText(slugOrName)
    );
    if (found) return found.label;
  }
  return slugOrName;
}

export function inferPriceRangeFromVnd(minPrice: number, maxPrice: number): PriceRangeCode | '' {
  const ref = maxPrice > 0 ? Math.round((Math.max(0, minPrice) + maxPrice) / 2) : Math.max(0, minPrice);
  if (ref <= 0) return '';
  if (ref <= 50_000) return 'duoi_50k';
  if (ref <= 150_000) return '50k_150k';
  if (ref <= 300_000) return '150k_300k';
  return 'tren_300k';
}

export function buildPlaceSearchKeywords(parts: Array<string | null | undefined>): string {
  const tokens = new Set<string>();
  for (const part of parts) {
    const norm = normalizeVietnameseText(part ?? '');
    if (norm) tokens.add(norm);
  }
  return Array.from(tokens).join(' ');
}

export interface FlatCategoryLike {
  id: string;
  name: string;
  slug: string;
  parent_id?: string | null;
  synonyms?: string[];
}

export interface CategoryTreeNode<T extends FlatCategoryLike> {
  parent: T;
  children: T[];
}

export const LEGACY_FLAT_CATEGORY_SLUGS = new Set([
  'an-uong',
  'ca-phe',
  'vui-choi',
  'da-ngoai-khac',
]);

/**
 * Organizes flat Supabase categories into a 2-level Parent -> Children tree.
 * Categories without parent_id act as Tier-1 parents; categories with parent_id attach under their parent.
 * When Tier-2 categories exist, obsolete empty legacy flat categories from migration 001 are hidden
 * so the UI never displays duplicate blank rows alongside the new 2-tier taxonomy.
 */
export function buildCategoryTree<T extends FlatCategoryLike>(rows: T[]): CategoryTreeNode<T>[] {
  const parents = rows.filter((r) => !r.parent_id);
  const childrenByParent = new Map<string, T[]>();
  const parentIds = new Set(parents.map((p) => p.id));

  for (const row of rows) {
    if (row.parent_id && parentIds.has(row.parent_id)) {
      const list = childrenByParent.get(row.parent_id) ?? [];
      list.push(row);
      childrenByParent.set(row.parent_id, list);
    }
  }

  const hasTier2Hierarchy = childrenByParent.size > 0;
  const visibleParents = hasTier2Hierarchy
    ? parents.filter(
        (p) => !LEGACY_FLAT_CATEGORY_SLUGS.has(p.slug) || (childrenByParent.get(p.id)?.length ?? 0) > 0
      )
    : parents;

  return visibleParents.map((parent) => ({
    parent,
    children: childrenByParent.get(parent.id) ?? [],
  }));
}
