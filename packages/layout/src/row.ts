/**
 * The cost of one row (docs/layout/COST.md): for a run of blocks, every lane and every composition of
 * the lane's columns into spans, each with its best baseline-snapped height. Rows that break any
 * SPEC 6 invariant are never produced.
 */
import type { LaneName } from './data';
import { WEIGHTS, besideCost, cropPermille, profileFor, spanCost, textPairCost, type CostProfile } from './cost';
import { fitBox, sidesOf, textStyle, type BoxFit } from './fit';
import { laneAllowed } from './defaultLane';
import { boxWidth, type WidthFrame } from './frame';
import { LayoutError } from './errors';
import { compositions, pairSpans, placementCost, type Composition, type LanePlan } from './plans';
import { linesAt, type Prepared, type PreparedText } from './prepare';
import { nominalSpans, ratioTier, siblingRatio, splitWidths } from './ratio';

export interface RowChoice {
  lane: LaneName;
  /** Spans; a ratio row's are nominal (SPEC 3.6). */
  spans: readonly number[];
  /** 0 on columns, else the ratio row's split. */
  split: number;
  height: number;
  /** The row is centred (SPEC 2.8): its boxes' content sits in the middle of its height. */
  align: boolean;
  cost: number;
}

export { compositions, distinctLanes } from './plans';

export function heightCost(fits: readonly BoxFit[], height: number): number {
  let cost = 0;
  for (const fit of fits) {
    if (fit.image) cost += WEIGHTS.crop * cropPermille(fit.image.an, fit.image.ad, fit.width, height - fit.caption);
    else cost += WEIGHTS.slack * (height - fit.need);
  }
  return cost;
}

/**
 * The best snapped height in [lo, hi]. Between consecutive breakpoints (each image's uncropped height)
 * every term is linear or concave in the height, so the optimum is at an end or next to a breakpoint.
 */
function chooseHeight(fits: readonly BoxFit[], lo: number, hi: number, b: number): { height: number; cost: number } {
  const candidates = [lo, hi];
  for (const fit of fits) {
    if (!fit.image) continue;
    const ideal = Math.floor((fit.image.ad * fit.width) / fit.image.an) + fit.caption;
    const below = ideal - (ideal % b);
    candidates.push(below, below + b);
  }
  let best = { height: lo, cost: Number.POSITIVE_INFINITY };
  for (const height of candidates.sort((x, y) => x - y)) {
    if (height < lo || height > hi) continue;
    const cost = heightCost(fits, height);
    if (cost < best.cost) best = { height, cost };
  }
  return best;
}

export function pairCost(items: readonly Prepared[], start: number, end: number, frame: WidthFrame): number {
  let texts = 0;
  for (let i = start; i < end; i++) if (items[i]?.kind === 'text') texts++;
  return textPairCost(texts) + besideCost(items[start]?.beside ?? false, frame.tier.columns);
}

/** Whether the boxes that have a first baseline share it (SPEC 2.5, `align.firstBaseline`). */
export function sameBaseline(items: readonly Prepared[], start: number, end: number): boolean {
  let beta = -1;
  for (let i = start; i < end; i++) {
    const own = items[i]?.beta ?? -1;
    if (own < 0) continue;
    if (beta >= 0 && own !== beta) return false;
    beta = own;
  }
  return true;
}

/** Each box's width, or undefined when adjacent widths break `ratio.siblings` (SPEC 6.5). */
export function boxWidths(frame: WidthFrame, plan: Pick<LanePlan, 'lane' | 'first'>, place: Pick<Composition, 'spans' | 'split'>): number[] | undefined {
  const widths: number[] = place.split !== 0 ? splitWidths(frame, plan.lane, place.split) : [];
  if (place.split === 0) {
    let col = plan.first;
    for (const span of place.spans) {
      widths.push(boxWidth(frame, col, span));
      col += span;
    }
  }
  if (!ratioTier(frame.tier.columns)) return widths;
  for (let j = 1; j < widths.length; j++) if (!siblingRatio(widths[j - 1] ?? 0, widths[j] ?? 0, frame.preset.ratioPowers)) return undefined;
  return widths;
}

/** The span hint's cost for item `item` on `span` columns at this frame's tier. */
export function hintCost(item: Prepared, span: number, frame: WidthFrame): number {
  return spanCost(item.span, span, frame.tier.columns);
}

export interface RowRequest {
  frame: WidthFrame;
  items: readonly Prepared[];
  start: number;
  end: number;
}

/** The row and lane weights of the rows that `first` starts (SPEC 2.6): its own variant's, else the page's. */
export function rowProfile(first: Prepared | undefined, frame: WidthFrame): CostProfile {
  return first?.variant === undefined ? frame.profile : profileFor(first.variant);
}

/** Whether blocks start..end-1 may share a centred row under the page's composition (SPEC 2.8). */
export function centrable(frame: WidthFrame, items: readonly Prepared[], start: number, end: number): boolean {
  if (end - start < 2 || frame.tier.columns < 8) return false;
  if (frame.composition === 'daring') return true;
  for (let i = start + 1; i < end; i++) if (items[i]?.beside) return true;
  if (frame.composition !== 'lively') return false;
  for (let i = start; i < end; i++) if (items[i]?.kind === 'image') return true;
  return false;
}

/** How a row may be drawn: top-aligned when its first baselines agree, centred when its composition allows. */
export interface RowModes {
  top: boolean;
  centre: boolean;
}

export function rowModes(frame: WidthFrame, items: readonly Prepared[], start: number, end: number): RowModes {
  return { top: sameBaseline(items, start, end), centre: centrable(frame, items, start, end) };
}

/** [lo, hi] snapped inward to the baseline, or undefined when empty. */
function snapped(lo: number, hi: number, b: number): [number, number] | undefined {
  const snappedLo = lo + ((b - (lo % b)) % b);
  const snappedHi = hi - (hi % b);
  return snappedLo > snappedHi ? undefined : [snappedLo, snappedHi];
}

/**
 * The row's snapped height interval (COST.md 1.1): top-aligned when that is feasible, else centred when the row
 * may be; `centred` tells which. Undefined when neither is feasible.
 */
function heightInterval(fits: readonly BoxFit[], b: number, modes: RowModes): { lo: number; hi: number; centred: boolean } | undefined {
  let lo = 1;
  let hi = Number.POSITIVE_INFINITY;
  let imageHi = Number.POSITIVE_INFINITY;
  let textHi = 0;
  for (const fit of fits) {
    lo = Math.max(lo, fit.lo);
    hi = Math.min(hi, fit.hi);
    if (fit.image) imageHi = Math.min(imageHi, fit.hi);
    else textHi = Math.max(textHi, fit.hi);
  }
  const top = modes.top ? snapped(lo, hi, b) : undefined;
  if (top) return { lo: top[0], hi: top[1], centred: false };
  if (!modes.centre) return undefined;
  const centre = snapped(lo, imageHi < Number.POSITIVE_INFINITY ? imageHi : textHi, b);
  return centre && { lo: centre[0], hi: centre[1], centred: true };
}

/** Picks the row's height in its snapped interval; undefined when infeasible or not under `bound`. */
export function finishRow(fits: readonly BoxFit[], cost: number, b: number, place: Pick<RowChoice, 'lane' | 'spans' | 'split'>, bound: number, modes: RowModes): RowChoice | undefined {
  const interval = heightInterval(fits, b, modes);
  if (!interval) return undefined;
  const chosen = chooseHeight(fits, interval.lo, interval.hi, b);
  const total = cost + chosen.cost;
  return total < bound ? { lane: place.lane, spans: place.spans, split: place.split, height: chosen.height, align: interval.centred, cost: total } : undefined;
}

/**
 * The row with blocks start..end-1 on fixed lane and spans (or ratio row `split`, whose spans are nominal), if feasible and cheaper than
 * `bound`. This is the plain path (for rowAt and tests); the search uses RowTable, which gives the same result faster.
 */
export function evaluateRow(req: RowRequest, lane: LaneName, given: readonly number[], bound = Number.POSITIVE_INFINITY, split = 0): RowChoice | undefined {
  const { frame, items, start, end } = req;
  if (split !== 0 && (end - start !== 2 || !ratioTier(frame.tier.columns))) return undefined;
  const { first, last } = frame.tier.lanes[lane];
  const spans = split === 0 ? given : pairSpans(nominalSpans(last - first + 1, split, frame.preset.ratioPowers));
  const modes = rowModes(frame, items, start, end);
  if ((!modes.top && !modes.centre) || !laneAllowed(frame, items[start], end - start, lane)) return undefined;
  const widths = boxWidths(frame, { lane, first }, { spans, split });
  if (!widths) return undefined;
  let cost = placementCost(rowProfile(items[start], frame), lane, spans, split, frame) + pairCost(items, start, end, frame);
  const fits: BoxFit[] = [];
  let col = first;
  for (let i = start; i < end && cost < bound; i++) {
    const item = items[i];
    const span = spans[i - start] ?? 0;
    const fit = item ? fitBox(item, widths[i - start] ?? 0, frame, sidesOf(col, span, frame.tier.columns)) : undefined;
    if (!fit || !item) return undefined;
    fits.push(fit);
    cost += fit.fixed + hintCost(item, span, frame);
    col += span;
  }
  if (cost >= bound) return undefined;
  return finishRow(fits, cost, frame.preset.baseline, { lane, spans, split }, bound, modes);
}

/** A heading's forced row: the full lane, as tall as its lines, at no cost (every layout has it). */
export function headingRow(frame: WidthFrame, item: PreparedText): RowChoice {
  const { first, last } = frame.tier.lanes.full;
  const width = boxWidth(frame, first, last - first + 1);
  const { size, lineHeight } = textStyle(item, frame);
  const { lines, overflow } = linesAt(item, size, width);
  if (overflow) throw new LayoutError('layout.infeasible', `heading "${item.id}" has a word wider than the full lane at width ${frame.w}`);
  const spans = compositions(last - first + 1, 1)[0] ?? [last - first + 1];
  return { lane: 'full', spans, split: 0, height: lines * lineHeight, align: false, cost: 0 };
}

/**
 * The forced row of a block that stands alone (SPEC 3.3): a heading's, or for a menu bar, footer, un-resized divider
 * or moving banner the one box filling the full lane at its cheapest height; undefined when that box is infeasible.
 */
export function aloneRow(frame: WidthFrame, items: readonly Prepared[], i: number): RowChoice | undefined {
  const item = items[i];
  if (item?.kind === 'text' || item?.kind === 'heading') return headingRow(frame, item);
  const { first, last } = frame.tier.lanes.full;
  // The canonical spans array: rows are told apart by the identity of their spans (keyed.ts).
  const spans = compositions(last - first + 1, 1)[0] ?? [last - first + 1];
  return evaluateRow({ frame, items, start: i, end: i + 1 }, 'full', spans);
}
