/**
 * Spacing as the author handles it (docs/editor/spacing.md): four roles (margin, gutter, row gap, section gap),
 * each a step on the proportion's spacing scale. Tight / Normal / Roomy move all four together; dragging a gap
 * moves one role. Whether a step is allowed is the solver's own rule (`spacingProblems`, SPEC 3.5), so a step
 * the editor offers always solves, and the verifier checks the same rules independently.
 */
import { SPACING_ROLES, insetOf, presetFor, spacingFloor, spacingProblems, spacingSteps, type Density, type Heuristic, type SpacingOffsets, type SpacingRole, type TierData } from '@layout-synth/layout';
import type { EditorDoc } from './doc';

export type Steps = Record<SpacingRole, number>;
export type SpacingPreset = 'tight' | 'normal' | 'roomy' | 'custom';

export const ROLE_NAMES: Record<SpacingRole, string> = { margin: 'Margin', gutter: 'Gutter', rowGap: 'Row gap', sectionGap: 'Section gap' };
export const ROLE_HELP: Record<SpacingRole, string> = {
  margin: 'Space between the page edge and the content.',
  gutter: 'Space between columns, and between blocks side by side.',
  rowGap: 'Space between one row of blocks and the next.',
  sectionGap: 'Space above each heading and around the menu and footer, between sections.',
};

const PRESET_STEP: Record<Exclude<SpacingPreset, 'custom'>, number> = { tight: -1, normal: 0, roomy: 1 };

/** The page's total step per role (density plus the per-role offsets). */
export function stepsOf(doc: Pick<EditorDoc, 'density' | 'spacing'>): Steps {
  return spacingSteps(doc.density, doc.spacing);
}

export function presetOf(steps: Steps): SpacingPreset {
  const first = steps.margin;
  if (!SPACING_ROLES.every((role) => steps[role] === first)) return 'custom';
  return first === -1 ? 'tight' : first === 0 ? 'normal' : first === 1 ? 'roomy' : 'custom';
}

/** The page with these steps, stored as a density when they are a preset and as offsets only otherwise. */
export function withSteps(doc: EditorDoc, steps: Steps): EditorDoc {
  const { density: _d, spacing: _s, ...rest } = doc;
  const preset = presetOf(steps);
  if (preset === 'tight' || preset === 'roomy') return { ...rest, density: preset };
  if (preset === 'normal') return rest;
  const spacing: SpacingOffsets = {};
  for (const role of SPACING_ROLES) if (steps[role] !== 0) spacing[role] = steps[role];
  return { ...rest, spacing };
}

export function withPreset(doc: EditorDoc, preset: Exclude<SpacingPreset, 'custom'>): EditorDoc {
  const step = PRESET_STEP[preset];
  return withSteps(doc, { margin: step, gutter: step, rowGap: step, sectionGap: step });
}

function offsetsOf(steps: Steps): SpacingOffsets {
  return { ...steps };
}

/** Why these steps can't be used (undefined when they can): the first rule they break. */
export function stepsProblem(heuristic: Heuristic, steps: Steps): string | undefined {
  return spacingProblems(heuristic, undefined, offsetsOf(steps))[0]?.message;
}

export function tierOf(heuristic: Heuristic, steps: Steps, w: number): TierData | undefined {
  return presetFor(heuristic, undefined, offsetsOf(steps)).tiers.find((t) => t.minWidth <= w && w <= t.maxWidth);
}

/** The pinned 8-column window (SPEC 3.5): margin and gutter don't move between its widths. */
export function pinnedReason(tier: TierData, role: SpacingRole): string | undefined {
  if (tier.columns !== 8 || (role !== 'margin' && role !== 'gutter')) return undefined;
  return `Fixed between ${tier.minWidth} and ${tier.maxWidth} px by the 8-column window`;
}

/** Why the role stops at its inset floor at w (SPEC 3.8) when its step asks for less, or undefined when it doesn't. */
export function floorReason(heuristic: Heuristic, steps: Steps, role: SpacingRole, w: number): string | undefined {
  const scale = presetFor(heuristic).spacingScale;
  const base = tierOf(heuristic, { margin: 0, gutter: 0, rowGap: 0, sectionGap: 0 }, w);
  const tier = tierOf(heuristic, steps, w);
  if (!base || !tier || pinnedReason(tier, role)) return undefined;
  const floor = spacingFloor(role, tier.columns, scale);
  const wanted = scale[scale.indexOf(base[role]) + steps[role]] ?? -1;
  if (floor === 0 || wanted >= floor) return undefined;
  return `Kept at ${floor} px here so content stays at least ${insetOf(tier.columns, scale)} px from its edge`;
}

export interface StepOption {
  step: number;
  /** The role's value at the current width with this step. */
  value: number;
  /** Why the step is refused (undefined: allowed). */
  reason: string | undefined;
}

/** Every step of `role` on the scale, with its value at w and whether it is allowed. */
export function stepOptions(heuristic: Heuristic, steps: Steps, role: SpacingRole, w: number): StepOption[] {
  const scale = presetFor(heuristic).spacingScale;
  const base = tierOf(heuristic, { margin: 0, gutter: 0, rowGap: 0, sectionGap: 0 }, w);
  if (!base) return [];
  const index = scale.indexOf(base[role]);
  const out: StepOption[] = [];
  for (let i = 0; i < scale.length; i++) {
    const step = i - index;
    const next = { ...steps, [role]: step };
    const tier = tierOf(heuristic, next, w);
    if (!tier) continue;
    out.push({ step, value: tier[role], reason: stepsProblem(heuristic, next) });
  }
  return out;
}

/** One step up or down for `role`, or why not. */
export function stepRole(heuristic: Heuristic, steps: Steps, role: SpacingRole, delta: number): { ok: true; steps: Steps } | { ok: false; message: string } {
  const next = { ...steps, [role]: steps[role] + delta };
  const problem = stepsProblem(heuristic, next);
  return problem ? { ok: false, message: problem } : { ok: true, steps: next };
}

/** The index of a value on the scale ("step 4"), counted from 1. */
export function scaleStep(heuristic: Heuristic, value: number): number | undefined {
  const i = presetFor(heuristic).spacingScale.indexOf(value);
  return i < 0 ? undefined : i + 1;
}

const FRACTIONS: Record<string, string> = { '1/2': '½', '1/3': '⅓', '2/3': '⅔', '1/4': '¼', '3/4': '¾' };

/** How `value` compares to `other`: "=", "½", "2×", "3/2×", or "≈ 1.6×" when no small fraction is within 3%. */
export function relation(value: number, other: number): string {
  if (other <= 0) return '';
  if (value === other) return '=';
  const ratio = value / other;
  for (let q = 1; q <= 4; q++) {
    for (let p = 1; p <= 4; p++) {
      if (Math.abs(ratio - p / q) / (p / q) > 0.03 || gcd(p, q) !== 1) continue;
      if (q === 1) return `${p}×`;
      return FRACTIONS[`${p}/${q}`] ?? `${p}/${q}×`;
    }
  }
  return `≈ ${ratio.toFixed(1)}×`;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/** "Row gap 24 px · step 3 · = gutter · ½ section gap", from the tier the page uses at this width. */
export function relationLabel(heuristic: Heuristic, tier: TierData, role: SpacingRole): string {
  const value = tier[role];
  const step = scaleStep(heuristic, value);
  const parts = [`${ROLE_NAMES[role]} ${value} px`];
  if (step !== undefined) parts.push(`step ${step}`);
  for (const other of SPACING_ROLES) {
    if (other === role) continue;
    const rel = relation(value, tier[other]);
    if (rel) parts.push(`${rel} ${ROLE_NAMES[other].toLowerCase()}`);
  }
  return parts.join(' · ');
}

export type { Density, SpacingRole };
export { SPACING_ROLES };
