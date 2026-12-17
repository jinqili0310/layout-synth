/** A row's height (docs/layout/COST.md 1.1, 1.2): the cheapest baseline-snapped height its boxes allow, top-aligned or centred. */
import { WEIGHTS, cropPermille } from './cost';
import type { BoxFit } from './fit';
import type { RowChoice } from './row';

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

/** How a row may be drawn: top-aligned when its first baselines agree, centred when its composition allows. */
export interface RowModes {
  top: boolean;
  centre: boolean;
  /** Pixels a box may leave below its content beyond its own `hi` (a row of surfaces, SPEC 6.5). */
  extra: number;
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
    hi = Math.min(hi, fit.hi + modes.extra);
    if (fit.image) imageHi = Math.min(imageHi, fit.hi);
    else textHi = Math.max(textHi, fit.hi + modes.extra);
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
