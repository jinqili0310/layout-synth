/**
 * Insets (SPEC 3.8): the least distance between content and the edge of its own surface, per width tier. The
 * page margin is at least the inset, and the section gap at least twice it, since a section's band edge sits
 * halfway across that gap; a step that would go lower stops at the floor.
 */
import type { SpacingRole } from './steps';

/** The inset is the smallest spacing member at least this, per column count. */
const INSET_AT_LEAST: Readonly<Record<number, number>> = { 4: 16, 8: 20, 12: 24 };

function atLeast(scale: readonly number[], x: number): number {
  return scale.find((m) => m >= x) ?? scale.at(-1) ?? x;
}

/** The tier's inset: the smallest spacing member at least 16, 20 or 24 px (4, 8, 12 columns). */
export function insetOf(columns: number, scale: readonly number[]): number {
  return atLeast(scale, INSET_AT_LEAST[columns] ?? 16);
}

/** The least value a spacing role may take in the tier: the inset for the margin, twice it (on the scale) for the section gap. */
export function spacingFloor(role: SpacingRole, columns: number, scale: readonly number[]): number {
  if (role === 'margin') return insetOf(columns, scale);
  if (role === 'sectionGap') return atLeast(scale, 2 * insetOf(columns, scale));
  return 0;
}
