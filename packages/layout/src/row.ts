/**
 * The cost of one row (docs/layout/COST.md): for a run of blocks, every lane and every composition of
 * the lane's columns into spans, each with its best baseline-snapped height. Rows that break any
 * SPEC 6 invariant are never produced.
 */
import type { LaneName } from './data';
import { MAX_ROW_BOXES, WEIGHTS, besideCost, cropPermille, spanCost, textPairCost } from './cost';
import { fitBox, textStyle, type BoxFit } from './fit';
import { laneAllowed } from './defaultLane';
import { boxWidth, type WidthFrame } from './frame';
import { LayoutError } from './errors';
import { compositions, lanePlans, pairSpans, placementCost, type Composition, type LanePlan } from './plans';
import { linesAt, type Prepared, type PreparedText } from './prepare';
import { nominalSpans, ratioTier, siblingRatio, splitWidths } from './ratio';

export interface RowChoice {
  lane: LaneName;
  /** Spans; a ratio row's are nominal (SPEC 3.6). */
  spans: readonly number[];
  /** 0 on columns, else the ratio row's split. */
  split: number;
  height: number;
  cost: number;
}

export { compositions, distinctLanes } from './plans';

function heightCost(fits: readonly BoxFit[], height: number): number {
  let cost = 0;
  for (const fit of fits) {
    if (fit.image) cost += WEIGHTS.crop * cropPermille(fit.image.an, fit.image.ad, fit.width, height);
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
    const ideal = Math.floor((fit.image.ad * fit.width) / fit.image.an);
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

function pairCost(items: readonly Prepared[], start: number, end: number, frame: WidthFrame): number {
  let texts = 0;
  for (let i = start; i < end; i++) if (items[i]?.kind === 'text') texts++;
  return textPairCost(texts) + besideCost(items[start]?.beside ?? false, frame.tier.columns);
}

/** Whether the boxes that have a first baseline share it (SPEC 2.5, `align.firstBaseline`). */
function sameBaseline(items: readonly Prepared[], start: number, end: number): boolean {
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
function boxWidths(frame: WidthFrame, plan: Pick<LanePlan, 'lane' | 'first'>, place: Pick<Composition, 'spans' | 'split'>): number[] | undefined {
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
function hintCost(item: Prepared, span: number, frame: WidthFrame): number {
  return spanCost(item.span, span, frame.tier.columns);
}

export interface RowRequest {
  frame: WidthFrame;
  items: readonly Prepared[];
  start: number;
  end: number;
}

/** Snaps the row's height interval to the baseline and picks its height; undefined when infeasible or not under `bound`. */
function finishRow(fits: readonly BoxFit[], lo: number, hi: number, cost: number, b: number, place: Pick<RowChoice, 'lane' | 'spans' | 'split'>, bound: number): RowChoice | undefined {
  const snappedLo = lo + ((b - (lo % b)) % b);
  const snappedHi = hi - (hi % b);
  if (snappedLo > snappedHi) return undefined;
  const chosen = chooseHeight(fits, snappedLo, snappedHi, b);
  const total = cost + chosen.cost;
  return total < bound ? { lane: place.lane, spans: place.spans, split: place.split, height: chosen.height, cost: total } : undefined;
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
  if (!sameBaseline(items, start, end) || !laneAllowed(frame, items[start], end - start, lane)) return undefined;
  const widths = boxWidths(frame, { lane, first: frame.tier.lanes[lane].first }, { spans, split });
  if (!widths) return undefined;
  let cost = placementCost(frame.profile, lane, spans, split, frame) + pairCost(items, start, end, frame);
  let lo = 1;
  let hi = Number.POSITIVE_INFINITY;
  const fits: BoxFit[] = [];
  for (let i = start; i < end && cost < bound; i++) {
    const item = items[i];
    const fit = item ? fitBox(item, widths[i - start] ?? 0, frame) : undefined;
    if (!fit || !item) return undefined;
    fits.push(fit);
    cost += fit.fixed + hintCost(item, spans[i - start] ?? 0, frame);
    lo = Math.max(lo, fit.lo);
    hi = Math.min(hi, fit.hi);
  }
  if (cost >= bound) return undefined;
  return finishRow(fits, lo, hi, cost, frame.preset.baseline, { lane, spans, split }, bound);
}

const SLOTS = 13;

/**
 * Row evaluation at one width for the search: each block's fit in each (column, span) is computed once, and
 * static costs come from per-tier tables, so a placement that cannot beat the bound costs one comparison.
 * Results equal evaluateRow's (search.test.ts checks the search against an exhaustive search over it).
 * Only blocks from `origin` on may be asked for; an incremental re-solve starts the table near its edit
 * and the cache doubles as the search moves forward, so it never pays for the whole page. The cache is
 * always a dense preallocated array: writing far past the end of an empty one makes it a slow sparse one.
 */
export class RowTable {
  readonly frame: WidthFrame;
  readonly items: readonly Prepared[];
  private readonly lanes: readonly LanePlan[];
  private readonly origin: number;
  private fits: (BoxFit | null | undefined)[];
  private readonly splitFits = new Map<number, BoxFit | null>();
  private readonly widths = new Map<Composition, readonly number[] | null>();

  constructor(frame: WidthFrame, items: readonly Prepared[], origin = 0) {
    this.frame = frame;
    this.items = items;
    this.lanes = lanePlans(frame);
    this.origin = origin;
    const blocks = items.length - origin;
    this.fits = new Array<BoxFit | null | undefined>((origin === 0 ? blocks : Math.min(blocks, 16)) * SLOTS * SLOTS);
  }

  private fitAt(i: number, col: number, span: number): BoxFit | null {
    const key = ((i - this.origin) * SLOTS + col) * SLOTS + span;
    if (key >= this.fits.length) this.grow(i);
    const known = this.fits[key];
    if (known !== undefined) return known;
    const item = this.items[i];
    const fit = (item && fitBox(item, boxWidth(this.frame, col, span), this.frame)) ?? null;
    this.fits[key] = fit;
    return fit;
  }

  private grow(i: number): void {
    const blocks = Math.min(this.items.length - this.origin, Math.max(2 * (i - this.origin + 1), 2 * this.fits.length / (SLOTS * SLOTS)));
    const fits = new Array<BoxFit | null | undefined>(blocks * SLOTS * SLOTS);
    this.fits.forEach((fit, key) => { fits[key] = fit; });
    this.fits = fits;
  }

  /** A ratio row box's fit at a pixel width, cached by (block, width). */
  private splitFitAt(i: number, width: number): BoxFit | null {
    const key = (i - this.origin) * 4096 + width;
    const known = this.splitFits.get(key);
    if (known !== undefined) return known;
    const item = this.items[i];
    const fit = (item && fitBox(item, width, this.frame)) ?? null;
    this.splitFits.set(key, fit);
    return fit;
  }

  /** The placement's box widths at this frame, or null when they break `ratio.siblings`; cached. */
  private widthsOf(plan: LanePlan, place: Composition): readonly number[] | null {
    const known = this.widths.get(place);
    if (known !== undefined) return known;
    const widths = boxWidths(this.frame, plan, place) ?? null;
    this.widths.set(place, widths);
    return widths;
  }

  private evaluate(start: number, end: number, plan: LanePlan, place: Composition, fixed: number, bound: number): RowChoice | undefined {
    const widths = this.widthsOf(plan, place);
    if (!widths) return undefined;
    const { spans, split } = place;
    let cost = fixed;
    let col = plan.first;
    let lo = 1;
    let hi = Number.POSITIVE_INFINITY;
    const fits: BoxFit[] = [];
    for (let i = start; i < end; i++) {
      const span = spans[i - start] ?? 0;
      const fit = split === 0 ? this.fitAt(i, col, span) : this.splitFitAt(i, widths[i - start] ?? 0);
      const item = this.items[i];
      if (!fit || !item) return undefined;
      cost += fit.fixed + hintCost(item, span, this.frame);
      if (cost >= bound) return undefined;
      fits.push(fit);
      if (fit.lo > lo) lo = fit.lo;
      if (fit.hi < hi) hi = fit.hi;
      col += span;
    }
    return finishRow(fits, lo, hi, cost, this.frame.preset.baseline, { lane: plan.lane, spans, split }, bound);
  }

  /** The cheapest feasible row for blocks start..end-1 that costs less than `bound`; ties keep the first in tie-break order. */
  best(start: number, end: number, bound = Number.POSITIVE_INFINITY): RowChoice | undefined {
    const count = end - start;
    if (count < 1 || count > MAX_ROW_BOXES || !sameBaseline(this.items, start, end)) return undefined;
    const pair = pairCost(this.items, start, end, this.frame);
    let best: RowChoice | undefined;
    let limit = bound;
    for (const plan of this.lanes) {
      if (count > plan.columns || (plan.leastFixed[count] ?? 0) + pair >= limit) continue;
      if (!laneAllowed(this.frame, this.items[start], count, plan.lane)) continue;
      for (const place of plan.byCount[count] ?? []) {
        if (place.fixed + pair >= limit) continue;
        const found = this.evaluate(start, end, plan, place, place.fixed + pair, limit);
        if (found) {
          best = found;
          limit = found.cost;
        }
      }
    }
    return best;
  }
}

/** A heading's forced row: the full lane, as tall as its lines, at no cost (every layout has it). */
export function headingRow(frame: WidthFrame, item: PreparedText): RowChoice {
  const { first, last } = frame.tier.lanes.full;
  const width = boxWidth(frame, first, last - first + 1);
  const { size, lineHeight } = textStyle(item, frame);
  const { lines, overflow } = linesAt(item, size, width);
  if (overflow) throw new LayoutError('layout.infeasible', `heading "${item.id}" has a word wider than the full lane at width ${frame.w}`);
  const spans = compositions(last - first + 1, 1)[0] ?? [last - first + 1];
  return { lane: 'full', spans, split: 0, height: lines * lineHeight, cost: 0 };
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
