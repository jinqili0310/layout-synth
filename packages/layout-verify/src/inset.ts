/**
 * Insets (SPEC 3.8), the verifier's own reading: content keeps at least the tier's inset from the edge of its
 * surface. The page margin is the page's inset; a section's band edge sits halfway across the gap before it, so
 * the section gap is at least twice the inset (both rounded up onto the spacing scale).
 */
import type { Frame } from './types';

/** Least inset per column count, before rounding up onto the spacing scale. */
const LEAST: ReadonlyMap<number, number> = new Map([[4, 16], [8, 20], [12, 24]]);

function upOnto(scale: readonly number[], x: number): number {
  for (const member of scale) if (member >= x) return member;
  return scale[scale.length - 1] ?? x;
}

/** The inset of a tier of `columns` columns on this spacing scale. */
export function tierInset(columns: number, scale: readonly number[]): number {
  return upOnto(scale, LEAST.get(columns) ?? 16);
}

/** The floor a stepped spacing field stops at: the inset (margin), twice the inset (section gap), none otherwise. */
export function insetFloor(field: string, columns: number, scale: readonly number[]): number {
  const inset = tierInset(columns, scale);
  if (field === 'margin') return inset;
  if (field === 'sectionGap') return upOnto(scale, 2 * inset);
  return 0;
}

/** The `inset` findings of one frame: its margin and its section gap against the tier's inset. */
export function insetProblems(frame: Frame, scale: readonly number[]): string[] {
  const inset = tierInset(frame.columns, scale);
  const out: string[] = [];
  if (frame.margin < inset) out.push(`page margin ${frame.margin} px < inset ${inset} px in the ${frame.columns}-column tier`);
  if (frame.sectionGap < 2 * inset) {
    out.push(`section gap ${frame.sectionGap} px leaves a band edge ${frame.sectionGap / 2} px from its content < inset ${inset} px in the ${frame.columns}-column tier`);
  }
  return out;
}
