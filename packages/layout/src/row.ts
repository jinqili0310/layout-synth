/**
 * The cost of one row (docs/layout/COST.md): for a run of blocks, every lane and every composition of
 * the lane's columns into spans, each with its best baseline-snapped height. Rows that break any
 * SPEC 6 invariant are never produced.
 */
import { LANE_ORDER, type LaneName } from './data';
import { MAX_ROW_BOXES, WEIGHTS, cropPermille, harmonyCost, laneCost, textPairCost } from './cost';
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
  return WEIGHTS.row + laneCost(lane) + textPairCost(texts) + harmonyCost(spans, frame.preset.split);
}

export interface RowRequest {
  frame: WidthFrame;
  items: readonly Prepared[];
  start: number;
  end: number;
}

/** The row with blocks start..end-1 on fixed lane and spans, if feasible and cheaper than `bound`. */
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
    if (!fit) return undefined;
    fits.push(fit);
    cost += fit.fixed;
    lo = Math.max(lo, fit.lo);
    hi = Math.min(hi, fit.hi);
    col += span;
  }
  if (cost >= bound) return undefined;
  const b = frame.preset.baseline;
  const snappedLo = lo + ((b - (lo % b)) % b);
  const snappedHi = hi - (hi % b);
  if (snappedLo > snappedHi) return undefined;
  const chosen = chooseHeight(fits, snappedLo, snappedHi, b);
  const total = cost + chosen.cost;
  return total < bound ? { lane, spans, height: chosen.height, cost: total } : undefined;
}

/** The cheapest feasible row for blocks start..end-1 that costs less than `bound`; ties keep the first in tie-break order. */
export function bestRow(req: RowRequest, bound = Number.POSITIVE_INFINITY): RowChoice | undefined {
  const count = req.end - req.start;
  if (count < 1 || count > MAX_ROW_BOXES) return undefined;
  let best: RowChoice | undefined;
  for (const lane of distinctLanes(req.frame)) {
    const { first, last } = req.frame.tier.lanes[lane];
    if (count > last - first + 1) continue;
    for (const spans of compositions(last - first + 1, count)) {
      const found = evaluateRow(req, lane, spans, Math.min(bound, best ? best.cost : bound));
      if (found) best = found;
    }
  }
  return best;
}

/** A heading's forced row: the full lane, as tall as its lines, at no cost (every layout has it). */
export function headingRow(frame: WidthFrame, item: PreparedText): RowChoice {
  const { first, last } = frame.tier.lanes.full;
  const width = boxWidth(frame, first, last - first + 1);
  const { size, lineHeight } = textStyle(item, frame);
  const { lines, overflow } = linesAt(item, size, width);
  if (overflow) throw new LayoutError('layout.infeasible', `heading "${item.id}" has a word wider than the full lane at width ${frame.w}`);
  return { lane: 'full', spans: [last - first + 1], height: lines * lineHeight, cost: 0 };
}
