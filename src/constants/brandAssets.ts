import vnCollageImg from '../img assets/01-vn.webp';
import vnTerraceArtImg from '../img assets/02-vn-art.webp';
import vnHighlandsArtImg from '../img assets/03-vn-art.webp';
import mocChauImg from '../img assets/04-moc-chau.webp';
import haLongImg from '../img assets/05-ha-long.webp';
import phongNhaImg from '../img assets/06-Phong-nha.webp';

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

/**
 * Curated Vietnam art & landscape gallery for the HomeView editorial showcase.
 * Static ES imports ensure Vite bundles & hashes all assets cleanly across all routes.
 */
export const HOME_GALLERY_IMAGES: ReadonlyArray<{ src: string; alt: string }> = [
  { src: haLongImg, alt: '' },
  { src: vnHighlandsArtImg, alt: '' },
  { src: mocChauImg, alt: '' },
  { src: vnTerraceArtImg, alt: '' },
  { src: phongNhaImg, alt: '' },
  { src: vnCollageImg, alt: '' },
];
