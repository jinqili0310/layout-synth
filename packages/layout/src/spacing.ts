/**
 * The spacing rules of SPEC 3.5: which density and per-role spacing offsets a preset can take. A page that
 * breaks one is invalid (validate.ts); the messages are plain language for the editor.
 */
import { presetFor, type PresetData, type TierData } from './data';
import { boxWidth, frameAt } from './frame';
import { movingRoles, spacingSteps, type SpacingOffsets, type SpacingRole } from './steps';
import type { Density, Heuristic } from './types.generated';

export interface SpacingProblem {
  rule: 'spacing.scale' | 'spacing.full' | 'spacing.text' | 'spacing.columns' | 'spacing.order';
  /** The role responsible, when there is exactly one (`spacing.scale` and `spacing.full`). */
  role?: SpacingRole;
  columns?: 4 | 8 | 12;
  message: string;
}

/** Narrowest full lane per column count (SPEC 3.5 `spacing.full`): what the heading-word argument of 8 needs. */
const FULL_MIN: Readonly<Record<number, number>> = { 4: 272, 8: 480, 12: 848 };
/** Text lane bounds (SPEC 3.5 `spacing.text`): `clip.word` below, `clip.width` and `cap.image` above. */
const TEXT_MIN = 228;
const TEXT_MAX = 712;

function scaleProblems(tier: TierData, scale: readonly number[], steps: Readonly<Record<SpacingRole, number>>): SpacingProblem[] {
  const columns = tier.columns;
  return movingRoles(columns).flatMap((role): SpacingProblem[] => {
    const index = scale.indexOf(tier[role]) + steps[role];
    if (index < 0) return [{ rule: 'spacing.scale', role, columns, message: 'No smaller step on the spacing scale' }];
    if (index >= scale.length) return [{ rule: 'spacing.scale', role, columns, message: 'No larger step on the spacing scale' }];
    return [];
  });
}

/** The width rules at the tier's narrowest and widest widths (lanes and columns only grow with w). */
function widthProblems(preset: PresetData, tier: TierData): SpacingProblem[] {
  const { columns, minWidth: lo, maxWidth: hi } = tier;
  const narrow = frameAt(preset, lo);
  const text = tier.lanes.text;
  const textWidth = (w: number) => boxWidth(w === lo ? narrow : frameAt(preset, w), text.first, text.last - text.first + 1);
  const out: SpacingProblem[] = [];
  const full = FULL_MIN[columns] ?? 0;
  if (narrow.contentWidth < full) out.push({ rule: 'spacing.full', role: 'margin', columns, message: `Would make the page narrower than ${full} px at ${lo} px` });
  if (textWidth(lo) < TEXT_MIN) out.push({ rule: 'spacing.text', columns, message: `Would make the text column narrower than ${TEXT_MIN} px at ${lo} px` });
  if (textWidth(hi) > TEXT_MAX) out.push({ rule: 'spacing.text', columns, message: `Would make the text column wider than ${TEXT_MAX} px at ${hi} px` });
  const b = preset.baseline;
  if (narrow.contentWidth - (columns - 1) * tier.gutter < columns * b) {
    out.push({ rule: 'spacing.columns', columns, message: `Would leave columns narrower than ${b} px at ${lo} px` });
  }
  if (tier.rowGap > tier.sectionGap) out.push({ rule: 'spacing.order', columns, message: "A section gap can't be smaller than the row gap" });
  return out;
}

/**
 * Every spacing rule of SPEC 3.5 the combination breaks (empty = legal): one problem per distinct message,
 * from the first tier (4, 8, 12 columns) that breaks it. A tier with a step off the scale reports only that,
 * since its other values do not exist.
 */
export function spacingProblems(heuristic: Heuristic, density: Density | undefined, spacing: SpacingOffsets | undefined): SpacingProblem[] {
  const normal = presetFor(heuristic);
  const moved = presetFor(heuristic, density, spacing);
  const steps = spacingSteps(density, spacing);
  const all = normal.tiers.flatMap((tier, i) => {
    const off = scaleProblems(tier, normal.spacingScale, steps);
    const at = moved.tiers[i];
    return off.length > 0 || !at ? off : widthProblems(moved, at);
  });
  const seen = new Set<string>();
  return all.filter((p) => {
    const id = `${p.rule}|${p.role ?? ''}|${p.message}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}
