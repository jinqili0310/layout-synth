/**
 * The site's logo (docs/editor/site.md "Logo"): absent by default, when the brand mark everywhere is the site name's
 * initial on a theme colour (theme/markColours.ts). An uploaded picture (io/logoFile.ts) replaces that mark in the
 * menu bar, the footer, the sidebar, Preview and Download. `top` shows the mark before the name in the menu bar.
 * Sites without a logo store and export exactly as before.
 */
import limitsJson from '../../../../docs/layout/data/limits.json';
import type { Site } from './site';

export interface LogoImage {
  /** A data URL: a PNG for a raster upload (downscaled), or the SVG as uploaded. */
  src: string;
  width: number;
  height: number;
}

export interface SiteLogo {
  /** Shown before the name in the menu bar. */
  top?: true;
  image?: LogoImage;
}

const [MIN_LOGO = 3, MAX_LOGO = 12] = limitsJson.composite.kinds.menu.logo;
const DATA_URL = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/;

function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function readImage(value: unknown): LogoImage | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { src, width, height } = value as Record<string, unknown>;
  if (typeof src !== 'string' || !DATA_URL.test(src) || !positive(width) || !positive(height)) return undefined;
  return { src, width, height };
}

/** A stored logo, its fields in the order withLogo writes them; undefined when it has neither. */
export function readLogo(value: unknown): SiteLogo | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const record = value as Record<string, unknown>;
  const image = readImage(record.image);
  const logo: SiteLogo = { ...(record.top === true ? { top: true } : {}), ...(image ? { image } : {}) };
  return logo.top || logo.image ? logo : undefined;
}

/**
 * The site with this logo, or without one when it is empty. The logo goes after the menu bar arrangement and
 * before the "Back to top" setting and the menu's links, the order readSite reads them in.
 */
export function withLogo(site: Site, logo: SiteLogo | undefined): Site {
  const { logo: _old, backToTop, menu, ...rest } = site;
  const kept = logo && (logo.top || logo.image) ? { logo: { ...(logo.top ? { top: true as const } : {}), ...(logo.image ? { image: logo.image } : {}) } } : {};
  return { ...rest, ...kept, ...(backToTop ? { backToTop } : {}), ...(menu ? { menu } : {}) };
}

/** The site showing the mark in the menu bar, or not. */
export function withTopLogo(site: Site, top: boolean): Site {
  return withLogo(site, { ...site.logo, top: top ? true : undefined });
}

/** The site with an uploaded picture, shown in the menu bar too: one undo step. */
export function withLogoImage(site: Site, image: LogoImage): Site {
  return withLogo(site, { top: true, image });
}

/** The site without its picture; the menu bar keeps its mark, now the initial. */
export function withoutLogoImage(site: Site): Site {
  return withLogo(site, site.logo?.top ? { top: true } : undefined);
}

/**
 * The menu block's `logo` (SPEC 2.5): its width in half-ems, the picture's shape at the bar's 1.5 em height, so
 * a square or the initial is 3 and a wide logo up to 12; undefined when the bar shows no mark.
 */
export function menuLogo(logo: SiteLogo | undefined): number | undefined {
  if (!logo?.top) return undefined;
  if (!logo.image) return MIN_LOGO;
  return Math.min(MAX_LOGO, Math.max(MIN_LOGO, Math.round((3 * logo.image.width) / logo.image.height)));
}

/** The CSS that paints every brand mark with the picture (the editor's and the exported page's). */
export function logoCss(image: LogoImage | undefined): string {
  if (!image) return '';
  return `.lp-page{--lp-logo:url("${image.src}")}.lp-page .lc-mark{background:var(--lp-logo) center/contain no-repeat;color:transparent;border-radius:0}`;
}
