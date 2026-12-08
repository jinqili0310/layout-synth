/**
 * The integer cost terms of a row (docs/layout/COST.md). Every term is a non-negative integer, so the
 * total cost of a layout is exact and the search's tie-break alone decides between equal layouts.
 */
import { LIMITS, type LaneName, type Ratio } from './data';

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
  /** Per row whose first block asks to sit beside the previous one (SPEC 2.6), at 8 and 12 columns. */
  beside: 3000,
  /** Per column a box's span is away from its block's preferred span (SPEC 2.6), at 8 and 12 columns. */
  span: 600,
  /** Per pair of adjacent boxes of a row on columns, at 8 and 12 columns: ratio rows (SPEC 3.6) pay none. */
  ratio: 300,
} as const;

/**
 * The weights a page's `variant` (SPEC 2.6) changes: the cost of a row and of each lane. Variant 0 is the
 * default (WEIGHTS.row, WEIGHTS.laneStep per step); the others are alternatives for "try another layout".
 */
export interface CostProfile {
  row: number;
  lanes: Readonly<Record<LaneName, number>>;
}

export const DEFAULT_PROFILE: CostProfile = { row: WEIGHTS.row, lanes: { text: 0, wide: WEIGHTS.laneStep, full: 2 * WEIGHTS.laneStep } };

export const PROFILES: readonly CostProfile[] = [
  DEFAULT_PROFILE,
  { row: WEIGHTS.row, lanes: { text: WEIGHTS.laneStep, wide: 0, full: WEIGHTS.laneStep } },
  { row: 3 * WEIGHTS.row, lanes: { text: 0, wide: WEIGHTS.laneStep, full: 2 * WEIGHTS.laneStep } },
  { row: 3 * WEIGHTS.row, lanes: { text: 2 * WEIGHTS.laneStep, wide: WEIGHTS.laneStep, full: 0 } },
];

/** The profile of a page's variant (0 when absent); validation has checked the range. */
export function profileFor(variant: number | undefined): CostProfile {
  return PROFILES[variant ?? 0] ?? DEFAULT_PROFILE;
}

/** Hints (SPEC 2.6) apply only from this many columns up: on phones blocks stack as the other costs decide. */
export const HINT_MIN_COLUMNS = 8;
/** Preferred spans are given in twelfths of the content width. */
export const SPAN_COLUMNS: number = LIMITS.hints.spanColumns;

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

/** Cost of a row's lane under a profile. */
export function laneCost(profile: CostProfile, lane: LaneName): number {
  return profile.lanes[lane];
}

/** A block's preferred span of 1..12 twelfths in a tier of `columns` columns, rounded half up, at least 1. */
export function preferredSpan(twelfths: number, columns: number): number {
  return Math.max(1, floorDiv(2 * twelfths * columns + SPAN_COLUMNS, 2 * SPAN_COLUMNS));
}

/** The span hint's cost for a box of `span` columns; 0 without a hint or below HINT_MIN_COLUMNS. */
export function spanCost(twelfths: number | undefined, span: number, columns: number): number {
  if (twelfths === undefined || columns < HINT_MIN_COLUMNS) return 0;
  return WEIGHTS.span * Math.abs(span - preferredSpan(twelfths, columns));
}

/** The beside hint's cost for a row that starts with a block that asked to sit beside the previous one. */
export function besideCost(beside: boolean, columns: number): number {
  return beside && columns >= HINT_MIN_COLUMNS ? WEIGHTS.beside : 0;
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
