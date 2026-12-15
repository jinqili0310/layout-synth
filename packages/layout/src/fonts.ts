/** The bundled fonts (SPEC 4.1): advances in one common unit per em, so every font compares alike. */
import fontJson from '../../../docs/layout/data/font-metrics.json';
import { LayoutError } from './errors';
import type { FontId, Fonts } from './types.generated';

export interface FontData {
  id: FontId;
  family: string;
  /** Advance in font units for code points 0 to 255; -1 where the font data has none. */
  advances: Int32Array;
  space: number;
}

const fail = (what: string): never => {
  throw new LayoutError('layout.data', `font data: ${what}`);
};

export const UNITS_PER_EM: number = fontJson.unitsPerEm;

function tableOf(advances: Record<string, number>): Int32Array {
  const table = new Int32Array(256).fill(-1);
  for (const [cp, adv] of Object.entries(advances)) {
    const index = Number(cp);
    if (Number.isInteger(index) && index >= 0 && index < 256) table[index] = adv;
  }
  return table;
}

export const FONTS: readonly FontData[] = fontJson.fonts.map((font) => {
  const advances = tableOf(font.advances);
  return { id: font.id as FontId, family: font.family, advances, space: advances[32] ?? fail(`${font.id} has no U+0020`) };
});

const BY_ID = new Map(FONTS.map((font) => [font.id, font]));

export function fontById(id: FontId | undefined): FontData {
  return BY_ID.get(id ?? (fontJson.default as FontId)) ?? fail(`no font ${id ?? fontJson.default}`);
}

export const DEFAULT_FONT: FontData = fontById(undefined);

/** A page's two fonts (SPEC 2.7): headings use `display`, text and composite blocks `body`. */
export interface PageFonts {
  display: FontData;
  body: FontData;
}

export function pageFonts(fonts: Fonts | undefined): PageFonts {
  return { display: fontById(fonts?.display), body: fontById(fonts?.body) };
}
