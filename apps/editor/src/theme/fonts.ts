/**
 * A Look's typefaces (SPEC 2.7, docs/editor/themes.md): the pack names a display and a body font from the bundled
 * list in docs/layout/data/font-metrics.json. The solver measures with them, so unlike colours they move text.
 */
import { DEFAULT_FONT, fontById, pageFonts, type FontId, type Fonts, type PageFonts } from '@layout-synth/layout';
import type { Pack } from './packs';

/** The page input's `fonts`, or undefined for the default pairing so a Classic page's bytes do not change. */
export function layoutFonts(pack: Pack): Fonts | undefined {
  const { display, body } = pack.fonts;
  if (display === DEFAULT_FONT.id && body === DEFAULT_FONT.id) return undefined;
  return { ...(display === DEFAULT_FONT.id ? {} : { display }), ...(body === DEFAULT_FONT.id ? {} : { body }) };
}

/** The measured fonts of a pack's pages. */
export function packPageFonts(pack: Pack): PageFonts {
  return pageFonts(layoutFonts(pack));
}

/** The CSS family a bundled font is loaded as in page.css; "Inter Layout" keeps its old name. */
export function cssFamily(id: FontId): string {
  return `${fontById(id).family} Layout`;
}

/** A font's display name, e.g. "DM Serif Display". */
export function fontName(id: FontId): string {
  return fontById(id).family;
}
