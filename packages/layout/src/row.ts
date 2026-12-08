/**
 * The cost of one row (docs/layout/COST.md): for a run of blocks, every lane and every composition of
 * the lane's columns into spans, each with its best baseline-snapped height. Rows that break any
 * SPEC 6 invariant are never produced.
 */
import { LANE_ORDER, type LaneName } from './data';
import { MAX_ROW_BOXES, WEIGHTS, besideCost, cropPermille, harmonyCost, laneCost, spanCost, textPairCost, type CostProfile } from './cost';
import { fitBox, textStyle, type BoxFit } from './fit';
import { boxWidth, type WidthFrame } from './frame';
import { LayoutError } from './errors';
import { linesAt, type Prepared, type PreparedText } from './prepare';

export interface RowChoice {
  lane: LaneName;
  spans: readonly number[];
  height: number;
  cost: number;
}

const COMPOSITIONS = new Map<number, readonly (readonly number[])[]>();

function compose(total: number, parts: number): number[][] {
  if (parts === 1) return [[total]];
  const out: number[][] = [];
  for (let first = 1; first <= total - parts + 1; first++) {
    for (const rest of compose(total - first, parts - 1)) out.push([first, ...rest]);
  }
  return out;
}

/** Every way to write `total` columns as `parts` positive spans, in lexicographic order. */
export function compositions(total: number, parts: number): readonly (readonly number[])[] {
  const key = total * 16 + parts;
  const cached = COMPOSITIONS.get(key);
  if (cached) return cached;
  const made = compose(total, parts);
  COMPOSITIONS.set(key, made);
  return made;
}

/** Lanes in tie-break order, skipping a lane whose columns repeat an earlier one (all three, at 4 columns). */
export function distinctLanes(frame: WidthFrame): LaneName[] {
  const seen = new Set<string>();
  return LANE_ORDER.filter((name) => {
    const { first, last } = frame.tier.lanes[name];
    const key = `${first}-${last}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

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

function staticCost(items: readonly Prepared[], start: number, end: number, lane: LaneName, spans: readonly number[], frame: WidthFrame): number {
  let texts = 0;
  for (let i = start; i < end; i++) if (items[i]?.kind === 'text') texts++;
  const { profile, tier } = frame;
  return profile.row + laneCost(profile, lane) + textPairCost(texts) + harmonyCost(spans, frame.preset.split) + besideCost(items[start]?.beside ?? false, tier.columns);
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
function finishRow(fits: readonly BoxFit[], lo: number, hi: number, cost: number, b: number, lane: LaneName, spans: readonly number[], bound: number): RowChoice | undefined {
  const snappedLo = lo + ((b - (lo % b)) % b);
  const snappedHi = hi - (hi % b);
  if (snappedLo > snappedHi) return undefined;
  const chosen = chooseHeight(fits, snappedLo, snappedHi, b);
  const total = cost + chosen.cost;
  return total < bound ? { lane, spans, height: chosen.height, cost: total } : undefined;
}

/**
 * The row with blocks start..end-1 on fixed lane and spans, if feasible and cheaper than `bound`. This is the
 * plain path (for rowAt and tests); the search uses RowTable, which gives the same result faster.
 */
export function evaluateRow(req: RowRequest, lane: LaneName, spans: readonly number[], bound = Number.POSITIVE_INFINITY): RowChoice | undefined {
  const { frame, items, start, end } = req;
  let cost = staticCost(items, start, end, lane, spans, frame);
  let col = frame.tier.lanes[lane].first;
  let lo = 1;
  let hi = Number.POSITIVE_INFINITY;
  const fits: BoxFit[] = [];
  for (let i = start; i < end && cost < bound; i++) {
    const item = items[i];
    const span = spans[i - start] ?? 0;
    const fit = item ? fitBox(item, boxWidth(frame, col, span), frame) : undefined;
    if (!fit || !item) return undefined;
    fits.push(fit);
    cost += fit.fixed + hintCost(item, span, frame);
    lo = Math.max(lo, fit.lo);
    hi = Math.min(hi, fit.hi);
    col += span;
  }
  if (cost >= bound) return undefined;
  return finishRow(fits, lo, hi, cost, frame.preset.baseline, lane, spans, bound);
}

interface Composition {
  spans: readonly number[];
  /** Row, lane and harmony cost: constant within a tier. */
  fixed: number;
}

interface LanePlan {
  lane: LaneName;
  first: number;
  columns: number;
  /** Compositions of the lane into k spans (index k), in tie-break order, and the least `fixed` among them. */
  byCount: readonly (readonly Composition[])[];
  leastFixed: readonly number[];
}

const LANE_PLANS = new WeakMap<CostProfile, WeakMap<WidthFrame['tier'], readonly LanePlan[]>>();

/**
 * Per cost profile and tier (each tier belongs to one preset, so its split is fixed): every candidate
 * placement and its static cost.
 */
function lanePlans(frame: WidthFrame): readonly LanePlan[] {
  const { profile } = frame;
  const byTier = LANE_PLANS.get(profile) ?? new WeakMap<WidthFrame['tier'], readonly LanePlan[]>();
  LANE_PLANS.set(profile, byTier);
  const cached = byTier.get(frame.tier);
  if (cached) return cached;
  const plans = distinctLanes(frame).map((lane): LanePlan => {
    const { first, last } = frame.tier.lanes[lane];
    const columns = last - first + 1;
    const byCount: Composition[][] = [[]];
    const leastFixed = [Number.POSITIVE_INFINITY];
    for (let k = 1; k <= MAX_ROW_BOXES; k++) {
      const list = k > columns ? [] : compositions(columns, k).map((spans) => ({
        spans, fixed: profile.row + laneCost(profile, lane) + harmonyCost(spans, frame.preset.split),
      }));
      byCount.push(list);
      leastFixed.push(list.reduce((least, c) => Math.min(least, c.fixed), Number.POSITIVE_INFINITY));
    }
    return { lane, first, columns, byCount, leastFixed };
  });
  byTier.set(frame.tier, plans);
  return plans;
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

  private evaluate(start: number, end: number, plan: LanePlan, spans: readonly number[], fixed: number, bound: number): RowChoice | undefined {
    let cost = fixed;
    let col = plan.first;
    let lo = 1;
    let hi = Number.POSITIVE_INFINITY;
    const fits: BoxFit[] = [];
    for (let i = start; i < end; i++) {
      const span = spans[i - start] ?? 0;
      const fit = this.fitAt(i, col, span);
      const item = this.items[i];
      if (!fit || !item) return undefined;
      cost += fit.fixed + hintCost(item, span, this.frame);
      if (cost >= bound) return undefined;
      fits.push(fit);
      if (fit.lo > lo) lo = fit.lo;
      if (fit.hi < hi) hi = fit.hi;
      col += span;
    }
    return finishRow(fits, lo, hi, cost, this.frame.preset.baseline, plan.lane, spans, bound);
  }

  /** The cheapest feasible row for blocks start..end-1 that costs less than `bound`; ties keep the first in tie-break order. */
  best(start: number, end: number, bound = Number.POSITIVE_INFINITY): RowChoice | undefined {
    const count = end - start;
    if (count < 1 || count > MAX_ROW_BOXES) return undefined;
    let texts = 0;
    for (let i = start; i < end; i++) if (this.items[i]?.kind === 'text') texts++;
    const pair = textPairCost(texts) + besideCost(this.items[start]?.beside ?? false, this.frame.tier.columns);
    let best: RowChoice | undefined;
    let limit = bound;
    for (const plan of this.lanes) {
      if (count > plan.columns || (plan.leastFixed[count] ?? 0) + pair >= limit) continue;
      for (const { spans, fixed } of plan.byCount[count] ?? []) {
        if (fixed + pair >= limit) continue;
        const found = this.evaluate(start, end, plan, spans, fixed + pair, limit);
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
  return { lane: 'full', spans, height: lines * lineHeight, cost: 0 };
}
