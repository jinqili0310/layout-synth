/**
 * The widths at which the page's layout changes (SPEC 5): where a frame tier starts, and where a row instance
 * starts. The width ruler draws them as tick marks.
 */
import type { Layout } from '@layout-synth/layout';

export interface Breakpoints {
  /** First widths of the frame ranges after the first (tier changes). */
  tiers: number[];
  /** First widths of row instances that are not tier starts, ascending and distinct. */
  rows: number[];
}

export function breakpointsOf(layout: Layout): Breakpoints {
  const min = layout.frames[0].from;
  const tiers = layout.frames.slice(1).map((f) => f.from);
  const tierSet = new Set(tiers);
  const rowSet = new Set<number>();
  for (const row of layout.rows) {
    if (row.from > min && !tierSet.has(row.from)) rowSet.add(row.from);
  }
  return { tiers, rows: [...rowSet].sort((a, b) => a - b) };
}

/**
 * Tick positions in pixels along a ruler `length` px long covering widths min..max, at most one per pixel:
 * a row tick that falls on the same pixel as a tier tick (or another row tick) is dropped.
 */
export function rulerTicks(points: Breakpoints, min: number, max: number, length: number): { x: number; major: boolean; width: number }[] {
  const at = (w: number): number => Math.round(((w - min) / (max - min)) * length);
  const used = new Set<number>();
  const ticks: { x: number; major: boolean; width: number }[] = [];
  for (const w of points.tiers) {
    used.add(at(w));
    ticks.push({ x: at(w), major: true, width: w });
  }
  for (const w of points.rows) {
    const x = at(w);
    if (used.has(x)) continue;
    used.add(x);
    ticks.push({ x, major: false, width: w });
  }
  return ticks.sort((a, b) => a.x - b.x);
}
