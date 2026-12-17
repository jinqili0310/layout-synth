/**
 * Spacing steps (SPEC 2.1 and 3.5): how many members along the spacing scale each spacing role of a tier
 * moves, from the page's density and its per-role `spacing` offsets.
 */
import type { Density } from './types.generated';

export type SpacingRole = 'margin' | 'gutter' | 'rowGap' | 'sectionGap';
export const SPACING_ROLES: readonly SpacingRole[] = ['margin', 'gutter', 'rowGap', 'sectionGap'];

/** The page's `spacing` input: steps added to the density's, per role; an absent role is 0. */
export type SpacingOffsets = Partial<Record<SpacingRole, number>>;

/** Offsets a page's `spacing` may hold (SPEC 2.1, page.schema.json `SpacingStep`). */
export const SPACING_OFFSET_RANGE: readonly [number, number] = [-8, 8];

const DENSITY_STEP: Readonly<Record<Density, number>> = { tight: -1, normal: 0, roomy: 1 };

/** Total step per role: o(density) + spacing[role] (SPEC 3.5). */
export function spacingSteps(density: Density | undefined, spacing: SpacingOffsets | undefined): Record<SpacingRole, number> {
  const o = DENSITY_STEP[density ?? 'normal'];
  return {
    margin: o + (spacing?.margin ?? 0),
    gutter: o + (spacing?.gutter ?? 0),
    rowGap: o + (spacing?.rowGap ?? 0),
    sectionGap: o + (spacing?.sectionGap ?? 0),
  };
}

const ALL_MOVE: readonly SpacingRole[] = SPACING_ROLES;
const GAPS_MOVE: readonly SpacingRole[] = ['rowGap', 'sectionGap'];

/** The roles a step moves in a tier: all four, except that the 8-column margin and gutter are pinned (SPEC 3.5). */
export function movingRoles(columns: number): readonly SpacingRole[] {
  return columns === 8 ? GAPS_MOVE : ALL_MOVE;
}
