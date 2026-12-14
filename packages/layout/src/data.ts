/**
 * The normative data of docs/layout/data, read as JSON into the solver's own types. The verifier reads the
 * same files with its own code; nothing else is shared.
 */
import presetsJson from '../../../docs/layout/data/presets.json';
import devicesJson from '../../../docs/layout/data/devices.json';
import limitsJson from '../../../docs/layout/data/limits.json';
import fontJson from '../../../docs/layout/data/font-metrics.json';
import { LayoutError } from './errors';
import type { Density, Heuristic } from './types.generated';

export type LaneName = 'text' | 'wide' | 'full';
/** Lane order of the fixed tie-break: narrowest first. */
export const LANE_ORDER: readonly LaneName[] = ['text', 'wide', 'full'];
export type Columns = 4 | 8 | 12;
export type Ratio = readonly [number, number];

export interface Lane {
  first: number;
  last: number;
}

export interface TierData {
  columns: Columns;
  minWidth: number;
  maxWidth: number;
  margin: number;
  gutter: number;
  rowGap: number;
  sectionGap: number;
  textSize: number;
  textLineHeight: number;
  headingSizes: readonly number[];
  headingLineHeights: readonly number[];
  lanes: Readonly<Record<LaneName, Lane>>;
}

/** P0 of SPEC 3: ratios are compared as integers in millionths. */
export const RATIO_ONE = 1_000_000;

export interface PresetData {
  key: string;
  split: Ratio;
  /** P0..P4 (SPEC 3): roundHalfUp(10^6 r^k), with P0 = 10^6. */
  ratioPowers: readonly number[];
  baseline: number;
  maxContentWidth: number;
  tiers: readonly TierData[];
}

function fail(message: string): never {
  throw new LayoutError('layout.data', `docs/layout/data: ${message}`);
}

export function pair(value: readonly number[], where: string): Ratio {
  const [a, b] = value;
  if (value.length !== 2 || a === undefined || b === undefined) fail(`${where} is not a pair`);
  return [a, b];
}

function columnsOf(value: number, where: string): Columns {
  if (value === 4 || value === 8 || value === 12) return value;
  return fail(`${where} has ${value} columns`);
}

function lane(value: readonly number[], where: string): Lane {
  const [first, last] = pair(value, where);
  return { first, last };
}

function ratioPowers(value: readonly number[], key: string): readonly number[] {
  if (value.length !== 4 || !value.every((p) => Number.isInteger(p) && p > RATIO_ONE)) fail(`${key} ratioPowers is not four integers above 10^6`);
  return [RATIO_ONE, ...value];
}

type RawTier = (typeof presetsJson.presets)['golden']['tiers'][number];

function readTier(raw: RawTier, where: string): TierData {
  return {
    ...raw,
    columns: columnsOf(raw.columns, where),
    lanes: { text: lane(raw.lanes.text, `${where} text`), wide: lane(raw.lanes.wide, `${where} wide`), full: lane(raw.lanes.full, `${where} full`) },
  };
}

export const DENSITIES: readonly Density[] = ['tight', 'normal', 'roomy'];

type RawPreset = (typeof presetsJson.presets)['golden'];
type Spacing = Pick<TierData, 'margin' | 'gutter' | 'rowGap' | 'sectionGap'>;

/** The tiers at a density: the normal tiers with the four spacing fields of the density table (SPEC 3.5). */
function densityTiers(raw: RawPreset, key: string, density: Density): TierData[] {
  const tiers = raw.tiers.map((tier, i) => readTier(tier, `${key} tier ${i}`));
  if (density === 'normal') return tiers;
  const table: readonly Spacing[] = raw.densities[density];
  if (table.length !== tiers.length) fail(`${key} densities.${density} has ${table.length} tiers`);
  return tiers.map((tier, i) => {
    const s = table[i] ?? fail(`${key} densities.${density} tier ${i}`);
    return { ...tier, margin: s.margin, gutter: s.gutter, rowGap: s.rowGap, sectionGap: s.sectionGap };
  });
}

const PRESETS: ReadonlyMap<string, PresetData> = new Map(
  Object.entries(presetsJson.presets).flatMap(([key, raw]) => DENSITIES.map((density): [string, PresetData] => [`${key}/${density}`, {
    key,
    split: pair(raw.split, `${key} split`),
    ratioPowers: ratioPowers(raw.ratioPowers, key),
    baseline: raw.baseline,
    maxContentWidth: raw.maxContentWidth,
    tiers: densityTiers(raw, key, density),
  }])),
);

export const PRESET_KEYS: readonly string[] = Object.keys(presetsJson.presets);

export function presetKey(heuristic: Heuristic): string {
  return heuristic.kind === 'golden' ? 'golden' : heuristic.ratio;
}

/** The preset of a heuristic at a spacing density (SPEC 3.5); no density means normal. */
export function presetFor(heuristic: Heuristic, density: Density = 'normal'): PresetData {
  const key = `${presetKey(heuristic)}/${density}`;
  return PRESETS.get(key) ?? fail(`no preset for ${key}`);
}

export const LIMITS = limitsJson;
export const MIN_WIDTH = limitsJson.widths[0] ?? fail('limits.widths');
export const MAX_WIDTH = limitsJson.widths[1] ?? fail('limits.widths');
export const UNITS_PER_EM: number = fontJson.unitsPerEm;

/** Advance in font units for code points 0 to 255; -1 where the font data has none. */
export const ADVANCES: Int32Array = (() => {
  const table = new Int32Array(256).fill(-1);
  for (const [cp, adv] of Object.entries(fontJson.advances)) {
    const index = Number(cp);
    if (Number.isInteger(index) && index >= 0 && index < 256) table[index] = adv;
  }
  return table;
})();

export const SPACE_ADVANCE: number = ADVANCES[32] ?? fail('no advance for U+0020');

interface Device {
  aspect: Ratio;
  lo: number;
  hi: number;
}

const DEVICES: readonly Device[] = devicesJson.devices.map((d) => {
  const [lo, hi] = pair(d.widths, `device ${d.id} widths`);
  return { aspect: pair(d.aspect, `device ${d.id} aspect`), lo, hi };
});

/** The image height cap at w (SPEC 7): the shortest device viewport whose width range holds w. */
export function imageCap(w: number): number {
  let cap = Number.POSITIVE_INFINITY;
  for (const { aspect: [aw, ah], lo, hi } of DEVICES) {
    if (w >= lo && w <= hi) cap = Math.min(cap, Math.floor((w * ah) / aw));
  }
  return Number.isFinite(cap) ? cap : fail(`no device covers width ${w}`);
}
