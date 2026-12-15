/**
 * The normative data of docs/layout/data, read as JSON and reshaped into the verifier's own types.
 * Nothing here is shared with the solver except the JSON files themselves.
 */
import presetsJson from '../../../docs/layout/data/presets.json';
import devicesJson from '../../../docs/layout/data/devices.json';
import limitsJson from '../../../docs/layout/data/limits.json';
import fontJson from '../../../docs/layout/data/font-metrics.json';
import { DENSITIES, DENSITY_STEPS, SPACING_FIELDS, scaleProblems, steppedSpacing, type Density, type DensityTables, type PresetScales, type Spacing } from './scales';

export type LaneName = 'text' | 'wide' | 'full';
export const LANE_NAMES: readonly LaneName[] = ['text', 'wide', 'full'];

export interface ColumnRange {
  first: number;
  last: number;
}

export interface Tier {
  columns: number;
  minWidth: number;
  maxWidth: number;
  margin: number;
  gutter: number;
  rowGap: number;
  sectionGap: number;
  textSize: number;
  textLineHeight: number;
  headingSizes: number[];
  headingLineHeights: number[];
  lanes: Record<LaneName, ColumnRange>;
}

export interface Preset {
  baseline: number;
  maxContentWidth: number;
  typeScale: number[];
  spacingScale: number[];
  /** P0..P4 of SPEC 3: the ratio's powers in millionths, P0 = 10^6. */
  powers: number[];
  /** The tiers at normal density, as presets.json lists them. */
  tiers: Tier[];
  /** The tiers at each density (SPEC 3.5): `tiers` with margin, gutter and gaps replaced; normal is `tiers`. */
  densities: Record<Density, Tier[]>;
}

/** P0 (SPEC 3). */
export const MILLION = 1000000;

export class DataError extends Error {
  readonly code = 'layout-verify.data';
}

export const MIN_WIDTH = limitsJson.widths[0] ?? 320;
export const MAX_WIDTH = limitsJson.widths[1] ?? 2560;
export const LIMITS = limitsJson;

function range(pair: number[], where: string): ColumnRange {
  const [first, last] = pair;
  if (pair.length !== 2 || first === undefined || last === undefined) throw new DataError(`${where}: expected a pair`);
  return { first, last };
}

/** Throws unless the preset's scales, gaps, heading sizes, line heights and ratio powers are those SPEC 3.5 derives. */
export function checkPresetScales(key: string, preset: PresetScales & { densities?: DensityTables }): void {
  const problems = scaleProblems(key, preset);
  if (problems.length > 0) throw new DataError(`presets.json ${key} does not follow SPEC 3.5: ${problems.join('; ')}`);
}

/** The tiers at a tabulated density: each tier with its four spacing fields replaced (SPEC 3). */
function atDensity(tiers: Tier[], table: readonly Spacing[], where: string): Tier[] {
  if (table.length !== tiers.length) throw new DataError(`${where}: expected ${tiers.length} entries`);
  return tiers.map((tier, i) => {
    const entry = table[i];
    if (!entry) throw new DataError(`${where}[${i}]: missing`);
    return { ...tier, margin: entry.margin, gutter: entry.gutter, rowGap: entry.rowGap, sectionGap: entry.sectionGap };
  });
}

function readPresets(): Map<string, Preset> {
  const out = new Map<string, Preset>();
  for (const [key, raw] of Object.entries(presetsJson.presets)) {
    checkPresetScales(key, raw);
    const tiers = raw.tiers.map((t) => ({
      ...t,
      lanes: {
        text: range(t.lanes.text, `${key} lanes.text`),
        wide: range(t.lanes.wide, `${key} lanes.wide`),
        full: range(t.lanes.full, `${key} lanes.full`),
      },
    }));
    if (raw.ratioPowers.length !== 4) throw new DataError(`${key} ratioPowers: expected four entries`);
    const powers = [MILLION, ...raw.ratioPowers];
    const densities = {
      tight: atDensity(tiers, raw.densities.tight, `${key} densities.tight`),
      normal: tiers,
      roomy: atDensity(tiers, raw.densities.roomy, `${key} densities.roomy`),
    };
    out.set(key, { baseline: raw.baseline, maxContentWidth: raw.maxContentWidth, typeScale: raw.typeScale, spacingScale: raw.spacingScale, powers, tiers, densities });
  }
  return out;
}

export const PRESETS = readPresets();

export function presetFor(key: string): Preset {
  const preset = PRESETS.get(key);
  if (!preset) throw new DataError(`unknown preset ${key}`);
  return preset;
}

export { DENSITIES, type Density };

/** A page's per-field spacing offsets (SPEC 2.1); absent fields are 0. */
export type SpacingOffsets = Partial<Record<(typeof SPACING_FIELDS)[number], number>>;

/** The total step of each spacing field: the density's step plus the field's offset (SPEC 3.5). */
export function totalSteps(density: Density = 'normal', offsets: SpacingOffsets = {}): Spacing {
  const at = (field: (typeof SPACING_FIELDS)[number]): number => DENSITY_STEPS[density] + (offsets[field] ?? 0);
  return { margin: at('margin'), gutter: at('gutter'), rowGap: at('rowGap'), sectionGap: at('sectionGap') };
}

/**
 * The tiers of a preset at a density and spacing (SPEC 3.1 and 3.5); normal by default. Without offsets these
 * are the tabulated density tiers; otherwise each moving field is stepped along the spacing scale from its normal
 * value, -1 where that leaves the scale (the spacing.scale rule reports it).
 */
export function tiersAt(preset: Preset, density: Density = 'normal', offsets?: SpacingOffsets): Tier[] {
  if (!offsets || SPACING_FIELDS.every((f) => (offsets[f] ?? 0) === 0)) return preset.densities[density];
  const steps = totalSteps(density, offsets);
  return preset.tiers.map((tier) => ({ ...tier, ...steppedSpacing(tier, preset.spacingScale, steps) }));
}

/** The tier containing w in a list of tiers (SPEC 3.1). */
export function tierIn(tiers: readonly Tier[], w: number): Tier {
  const tier = tiers.find((t) => t.minWidth <= w && w <= t.maxWidth);
  if (!tier) throw new DataError(`no tier contains width ${w}`);
  return tier;
}

/** The tier whose width range contains w, at a density and spacing (SPEC 3.1); normal by default. */
export function tierAt(preset: Preset, w: number, density: Density = 'normal', offsets?: SpacingOffsets): Tier {
  return tierIn(tiersAt(preset, density, offsets), w);
}

export const UNITS_PER_EM = fontJson.unitsPerEm;

/** One bundled font (SPEC 4.1): advances per code point 0..255 in the common unit U; -1 where none. */
export interface FontTable {
  id: string;
  advances: Int32Array;
  space: number;
}

function fontTable(font: (typeof fontJson.fonts)[number]): FontTable {
  if (UNITS_PER_EM % font.fontUnitsPerEm !== 0) throw new DataError(`font ${font.id}: ${font.fontUnitsPerEm} does not divide ${UNITS_PER_EM}`);
  const table = new Int32Array(256).fill(-1);
  for (const [cp, adv] of Object.entries(font.advances)) {
    const index = Number(cp);
    if (Number.isInteger(index) && index >= 0 && index < 256) table[index] = adv;
  }
  const space = table[32] ?? -1;
  if (space < 0) throw new DataError(`font ${font.id}: no advance for U+0020`);
  return { id: font.id, advances: table, space };
}

/** Every bundled font, in file order. */
export const FONT_TABLES: readonly FontTable[] = fontJson.fonts.map(fontTable);

/** The font an absent `fonts` field means (SPEC 2.7). */
export const DEFAULT_FONT_TABLE: FontTable =
  FONT_TABLES.find((font) => font.id === fontJson.default) ?? ((): never => { throw new DataError(`no default font ${fontJson.default}`); })();

export function fontTableOf(id: string | undefined): FontTable {
  if (id === undefined) return DEFAULT_FONT_TABLE;
  const font = FONT_TABLES.find((f) => f.id === id);
  if (!font) throw new DataError(`no font ${id}`);
  return font;
}

/** The page's two fonts (SPEC 2.7): headings in `display`, text and composite blocks in `body`. */
export interface PageFontTables {
  display: FontTable;
  body: FontTable;
}

export function pageFontTables(fonts: { display?: string; body?: string } | undefined): PageFontTables {
  return { display: fontTableOf(fonts?.display), body: fontTableOf(fonts?.body) };
}

export const DEFAULT_PAGE_FONTS: PageFontTables = pageFontTables(undefined);

/** Image height cap at each width (SPEC 7), indexed by w - MIN_WIDTH. */
export const IMAGE_CAP: Int32Array = (() => {
  const caps = new Int32Array(MAX_WIDTH - MIN_WIDTH + 1).fill(-1);
  for (let w = MIN_WIDTH; w <= MAX_WIDTH; w++) {
    let cap = -1;
    for (const device of devicesJson.devices) {
      const [aw, ah] = device.aspect;
      const [lo, hi] = device.widths;
      if (aw === undefined || ah === undefined || lo === undefined || hi === undefined) throw new DataError(`device ${device.id}: bad pair`);
      if (w < lo || w > hi) continue;
      const height = Math.floor((w * ah) / aw);
      if (cap < 0 || height < cap) cap = height;
    }
    if (cap < 0) throw new DataError(`no device covers width ${w}`);
    caps[w - MIN_WIDTH] = cap;
  }
  return caps;
})();

export function imageCapAt(w: number): number {
  return IMAGE_CAP[w - MIN_WIDTH] ?? -1;
}
