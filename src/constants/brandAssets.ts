/**
 * Official Chốt Kèo visual assets provided for brand consistency across
 * navigation, favicon, landing hero, auth modal, results, and Trip Planner.
 */
export const BRAND_ASSETS = {
  logo: '/assets/aistudio/Logo_Ch_t_K_o_xanh_v_ng_vui_nh_n_79c43f92.webp',
  mascotHero: '/assets/aistudio/05-cutout-_1__f6fadcf8.webp',
  phoneVote: '/assets/aistudio/07-cutout_13df3def.webp',
  scheduleNotepad: '/assets/aistudio/02-cutout_3f022fd2.webp',
  backpackCamp: '/assets/aistudio/06-cutout_ae5e9269.webp',
  badgeChotLich: '/assets/aistudio/01-cutout_9ffdba25.webp',
  badgeFullTeam: '/assets/aistudio/04-cutout_55a501d7.webp',
  badgeKeoThom: '/assets/aistudio/05-cutout_30b78339.webp',
} as const;

export interface HomeGalleryImage {
  src: string;
  alt: string;
}

/**
 * Auto-discovers all top-level images directly inside `src/img assets/`
 * (subfolders such as `_nhap/` or `_cu/` are intentionally excluded).
 * Dropping or removing files in `src/img assets/` automatically updates
 * both Vite dev HMR and production builds without manual imports.
 */
const homeGalleryModules = import.meta.glob<string>(
  '../img assets/*.{webp,png,jpg,jpeg,avif,WEBP,PNG,JPG,JPEG,AVIF}',
  { eager: true, import: 'default' }
);

export const HOME_GALLERY_IMAGES: ReadonlyArray<HomeGalleryImage> = Object.entries(
  homeGalleryModules
)
  .sort(([pathA], [pathB]) =>
    pathA.localeCompare(pathB, undefined, { numeric: true, sensitivity: 'base' })
  )
  .map(([, src]) => ({ src, alt: '' }));

/**
 * Returns a freshly shuffled copy (Fisher-Yates) for randomized slideshow order on each visit.
 */
export function shuffleHomeGalleryImages(
  images: ReadonlyArray<HomeGalleryImage>
): HomeGalleryImage[] {
  const result = [...images];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
