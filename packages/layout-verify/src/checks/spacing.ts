/**
 * The spacing input of SPEC 2.1 and the spacing rules of SPEC 3.5: spacing.scale, spacing.full, spacing.text,
 * spacing.columns and spacing.order, checked at the tiers the page's density and spacing give.
 */
import { PRESETS, tiersAt, totalSteps, type Preset, type Tier } from '../data';
import { SPACING_FIELDS, moves, type SpacingField } from '../scales';
import { presetKey, type Page } from '../types';
import { createGrid, fillGrid } from './geometry';

/** SPEC 2.1: each spacing field is an integer in this range. */
const OFFSET_MIN = -8;
const OFFSET_MAX = 8;
/** SPEC 3.5 spacing.full: the least full-lane width at a tier's minimum width, by column count. */
const FULL_MIN = new Map<number, number>([[4, 272], [8, 480], [12, 848]]);
/** SPEC 3.5 spacing.text: the text lane's least width at a tier's minimum width and greatest at its maximum. */
const TEXT_MIN = 228;
const TEXT_MAX = 712;

/** Problems with the shape of `spacing` (SPEC 2.1); the schema says the same, and this does not trust it. */
function shapeProblems(spacing: unknown): string[] {
  if (typeof spacing !== 'object' || spacing === null || Array.isArray(spacing)) return ['spacing is not an object'];
  const fields: readonly string[] = SPACING_FIELDS;
  const out = Object.keys(spacing).filter((k) => !fields.includes(k)).map((k) => `spacing has an unknown field ${k}`);
  for (const [key, value] of Object.entries(spacing)) {
    if (!fields.includes(key) || value === undefined) continue;
    const ok = typeof value === 'number' && Number.isInteger(value) && value >= OFFSET_MIN && value <= OFFSET_MAX;
    if (!ok) out.push(`spacing.${key} ${String(value)} is not an integer in ${OFFSET_MIN}..${OFFSET_MAX}`);
  }
  return out;
}

/** spacing.scale: each moving field's stepped index stays on the spacing scale. */
function scaleProblems(preset: Preset, page: Page): string[] {
  const steps = totalSteps(page.density, page.spacing);
  const out: string[] = [];
  for (const tier of preset.tiers) {
    for (const field of SPACING_FIELDS) {
      if (!moves(tier.columns, field)) continue;
      const index = preset.spacingScale.indexOf(tier[field]) + steps[field];
      if (index < 0 || index >= preset.spacingScale.length) {
        out.push(`spacing.scale: ${field} step ${steps[field]} leaves the spacing scale in the ${tier.columns}-column tier`);
      }
    }
  }
  return out;
}

interface Lanes {
  full: number;
  text: number;
  /** The width the columns share, C - (n - 1) g (SPEC 3.2). */
  shared: number;
}

/** The full and text lane widths at w (SPEC 3.2, 3.3), from the verifier's own column edges. */
function lanesAt(tier: Tier, w: number, preset: Preset): Lanes {
  const grid = createGrid();
  fillGrid(grid, w, tier, preset.maxContentWidth);
  const n = tier.columns;
  const width = (first: number, last: number): number => (grid.right[last] ?? 0) - (grid.left[first] ?? 0);
  const shared = Math.min(w - 2 * tier.margin, preset.maxContentWidth) - (n - 1) * tier.gutter;
  return { full: width(0, n - 1), text: width(tier.lanes.text.first, tier.lanes.text.last), shared };
}

/** spacing.full, spacing.text, spacing.columns and spacing.order in one tier with on-scale spacing. */
function tierProblems(tier: Tier, preset: Preset): string[] {
  const out: string[] = [];
  const n = tier.columns;
  const lo = lanesAt(tier, tier.minWidth, preset);
  const hi = lanesAt(tier, tier.maxWidth, preset);
  const full = FULL_MIN.get(n) ?? 0;
  const at = `in the ${n}-column tier`;
  if (lo.full < full) out.push(`spacing.full: full lane ${lo.full} px < ${full} px at ${tier.minWidth} px ${at}`);
  if (lo.text < TEXT_MIN) out.push(`spacing.text: text lane ${lo.text} px < ${TEXT_MIN} px at ${tier.minWidth} px ${at}`);
  if (hi.text > TEXT_MAX) out.push(`spacing.text: text lane ${hi.text} px > ${TEXT_MAX} px at ${tier.maxWidth} px ${at}`);
  if (lo.shared < n * preset.baseline) {
    out.push(`spacing.columns: columns share ${lo.shared} px < ${n} x ${preset.baseline} px at ${tier.minWidth} px ${at}`);
  }
  if (tier.rowGap > tier.sectionGap) out.push(`spacing.order: row gap ${tier.rowGap} > section gap ${tier.sectionGap} ${at}`);
  return out;
}

function onScale(tier: Tier): boolean {
  const fields: readonly SpacingField[] = SPACING_FIELDS;
  return fields.every((field) => tier[field] >= 0);
}

/** Every spacing problem of a page (SPEC 2.1, 3.5): its shape, then the five spacing rules. */
export function spacingProblems(page: Page): string[] {
  if (page.spacing === undefined) return [];
  const shape = shapeProblems(page.spacing);
  if (shape.length > 0) return shape;
  const preset = PRESETS.get(presetKey(page.heuristic));
  if (!preset) return [];
  const scale = scaleProblems(preset, page);
  const tiers = tiersAt(preset, page.density, page.spacing).filter(onScale);
  return [...scale, ...tiers.flatMap((tier) => tierProblems(tier, preset))];
}
