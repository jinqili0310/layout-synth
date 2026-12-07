/**
 * The integer cost terms of a row (docs/layout/COST.md). Every term is a non-negative integer, so the
 * total cost of a layout is exact and the search's tie-break alone decides between equal layouts.
 */
import type { LaneName, Ratio } from './data';

export const WEIGHTS = {
  /** Every non-heading row: rows are not split needlessly. */
  row: 1000,
  /** Per lane step beyond the text lane (wide 1 step, full 2). */
  laneStep: 150,
  /** Per extra text box in a row: paragraphs read best stacked. */
  textPair: 2500,
  /** Per pixel of empty space below a text box's last line. */
  slack: 4,
  /** Per per-mille of an image's area cut away by its crop. */
  crop: 2,
  /** Per per-mille that two adjacent spans deviate from 1:1 or the preset's split. */
  harmony: 1,
  /** Divisor of the squared shortfall of an image below its comfortable width. */
  imageComfortDivisor: 4,
  /** Per squared character outside the comfortable measure, for text of two or more lines. */
  measure: 2,
} as const;

/** Comfortable measure, characters per line. */
export const MEASURE_RANGE: Ratio = [45, 75];
/** An image is comfortable at least this wide, or a quarter of the content width when that is wider. */
export const IMAGE_COMFORT_MIN = 160;
/** Most boxes in a row. */
export const MAX_ROW_BOXES = 4;

/** floor(a / b) for integers a >= 0, b > 0, exactly (the remainder of two integer doubles is exact). */
export function floorDiv(a: number, b: number): number {
  return (a - (a % b)) / b;
}

export function ceilDiv(a: number, b: number): number {
  return floorDiv(a + b - 1, b);
}

const LANE_STEPS: Readonly<Record<LaneName, number>> = { text: 0, wide: 1, full: 2 };

export function laneCost(lane: LaneName): number {
  return WEIGHTS.laneStep * LANE_STEPS[lane];
}

function pairHarmony(a: number, b: number, split: Ratio): number {
  const big = Math.max(a, b);
  const small = Math.min(a, b);
  const [p, q] = split;
  const even = floorDiv(1000 * (big - small), small);
  const golden = floorDiv(1000 * Math.abs(big * q - small * p), small * q);
  return Math.min(even, golden);
}

/** Deviation of each pair of adjacent spans from 1:1 or the preset's split (in either order). */
export function harmonyCost(spans: readonly number[], split: Ratio): number {
  let sum = 0;
  for (let i = 1; i < spans.length; i++) sum += pairHarmony(spans[i - 1] ?? 1, spans[i] ?? 1, split);
  return WEIGHTS.harmony * sum;
}

export function textPairCost(textBoxes: number): number {
  return WEIGHTS.textPair * Math.max(0, textBoxes - 1);
}

/** Measure cost: zero for one line (a short line is never too narrow) and inside MEASURE_RANGE. */
export function measureCost(charsPerLine: number, lines: number): number {
  if (lines < 2) return 0;
  const [lo, hi] = MEASURE_RANGE;
  const off = charsPerLine < lo ? lo - charsPerLine : Math.max(0, charsPerLine - hi);
  return WEIGHTS.measure * off * off;
}

/** The width below which an image box starts to pay the comfort cost. */
export function comfortWidth(contentWidth: number): number {
  return Math.max(IMAGE_COMFORT_MIN, floorDiv(contentWidth, 4));
}

export function imageComfortCost(width: number, contentWidth: number): number {
  const comfortable = comfortWidth(contentWidth);
  const short = Math.max(0, comfortable - width);
  return floorDiv(short * short, WEIGHTS.imageComfortDivisor);
}

/**
 * Per-mille of the image's area cut away when an an:ad image covers a W x H box: the image is scaled to
 * cover, so the cut is |an*H - ad*W| over the larger of an*H and ad*W.
 */
export function cropPermille(an: number, ad: number, width: number, height: number): number {
  const across = an * height;
  const down = ad * width;
  return floorDiv(1000 * Math.abs(across - down), Math.max(across, down));
}
