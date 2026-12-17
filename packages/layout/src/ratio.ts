/**
 * Ratio rows and sibling ratios (SPEC 3.6, 6.5 `ratio.siblings`): two boxes that divide a lane at the guide for
 * r^|k|, and the test that adjacent box widths are a power of r within 2%. All arithmetic is in integers.
 */
import { HINT_MIN_COLUMNS, floorDiv } from './cost';
import { RATIO_ONE, type LaneName } from './data';
import type { WidthFrame } from './frame';
import type { Row } from './types.generated';

/** Ratio-row splits in tie-break order (COST 2). */
export const SPLITS: readonly number[] = [1, -1, 2, -2];
/** Highest power of r that sibling widths may be apart (SPEC 6.5). */
const MAX_POWER = 4;
/** Tolerance of a sibling ratio: 1 / 50 = 2%. */
const TOLERANCE = 50;

/** A split as the layout's Row field: undefined for a row on columns. */
export function splitField(split: number | undefined): Row['split'] {
  return split === 1 || split === -1 || split === 2 || split === -2 ? split : undefined;
}

/** Whether ratio rules apply in a tier of `columns` columns. */
export function ratioTier(columns: number): boolean {
  return columns >= HINT_MIN_COLUMNS;
}

/** The narrow box of a ratio row: share / (1 + r^|k|) rounded half up (SPEC 3.6). */
function narrowShare(share: number, k: number, powers: readonly number[]): number {
  const q = RATIO_ONE + (powers[Math.abs(k)] ?? RATIO_ONE);
  return floorDiv(2 * share * RATIO_ONE + q, 2 * q);
}

/** The nominal spans of a ratio row in a lane of `columns` columns (SPEC 3.6). */
export function nominalSpans(columns: number, k: number, powers: readonly number[]): [number, number] {
  const narrow = Math.max(1, Math.min(columns - 1, narrowShare(columns, k, powers)));
  return k > 0 ? [columns - narrow, narrow] : [narrow, columns - narrow];
}

/** Widths of a ratio row's two boxes on lane first..last (SPEC 3.6). */
export function splitWidths(frame: WidthFrame, lane: LaneName, k: number): [number, number] {
  const { first, last } = frame.tier.lanes[lane];
  const usable = (frame.right[last] ?? 0) - (frame.left[first] ?? 0) - frame.tier.gutter;
  const narrow = narrowShare(usable, k, frame.preset.ratioPowers);
  return k > 0 ? [usable - narrow, narrow] : [narrow, usable - narrow];
}

/** Whether widths a and b are r^k apart for some k in 0..4, within 2% (SPEC 6.5). */
export function siblingRatio(a: number, b: number, powers: readonly number[]): boolean {
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  for (let k = 0; k <= MAX_POWER; k++) {
    const p = powers[k] ?? RATIO_ONE;
    if (TOLERANCE * Math.abs(RATIO_ONE * hi - p * lo) <= p * lo) return true;
  }
  return false;
}

/** x and width of each box of a row at a frame (SPEC 5.1 and 3.6). */
export function placeRow(frame: WidthFrame, row: Pick<Row, 'lane' | 'split' | 'boxes'>): { x: number; width: number }[] {
  const { split } = row;
  if (split !== undefined && row.boxes.length === 2) {
    const [w0, w1] = splitWidths(frame, row.lane, split);
    const x = frame.left[frame.tier.lanes[row.lane].first] ?? 0;
    return [{ x, width: w0 }, { x: x + w0 + frame.tier.gutter, width: w1 }];
  }
  return row.boxes.map((box) => {
    const x = frame.left[box.col] ?? 0;
    return { x, width: (frame.right[box.col + box.span - 1] ?? x) - x };
  });
}
