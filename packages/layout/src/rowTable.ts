/** The search's row evaluation at one width (docs/layout/COST.md): RowTable, with fits cached per (block, column, span). */
import { MAX_ROW_BOXES } from './cost';
import { laneAllowed } from './defaultLane';
import { fitBox, sidesOf, type BoxFit } from './fit';
import { boxWidth, type WidthFrame } from './frame';
import { lanePlans, type Composition, type LanePlan } from './plans';
import type { Prepared } from './prepare';
import { finishRow, type RowModes } from './height';
import { boxWidths, hintCost, pairCost, rowModes, rowProfile, type RowChoice } from './row';
import { RunSpans, runKind, spansMatch } from './runs';

const SLOTS = 13;

const TABLES = new WeakMap<readonly Prepared[], WeakMap<WidthFrame, RowTable>>();

/** The spans run members of blocks start..end-1 must take (runs.ts), for the plain path; undefined when none is bound. */
export function boundSpans(frame: WidthFrame, items: readonly Prepared[], start: number, end: number): number[] | undefined {
  let member = false;
  for (let i = start; i < end; i++) if (runKind(items[i]) !== undefined) member = true;
  if (!member) return undefined;
  let tables = TABLES.get(items);
  if (!tables) {
    tables = new WeakMap();
    TABLES.set(items, tables);
  }
  let table = tables.get(frame);
  if (!table) {
    table = new RowTable(frame, items);
    tables.set(frame, table);
  }
  return table.boundSpans(start, end);
}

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
  private readonly runs: RunSpans;

  constructor(frame: WidthFrame, items: readonly Prepared[], origin = 0) {
    this.frame = frame;
    this.items = items;
    this.lanes = lanePlans(frame);
    this.origin = origin;
    this.runs = new RunSpans(frame, items, (start, end, bound) => this.best(start, end, bound));
    const blocks = items.length - origin;
    this.fits = new Array<BoxFit | null | undefined>((origin === 0 ? blocks : Math.min(blocks, 16)) * SLOTS * SLOTS);
  }

  /** The spans of blocks start..end-1 that belong to runs (SPEC 3.7, `run.span`), or undefined when none does. */
  boundSpans(start: number, end: number): number[] | undefined {
    return this.runs.range(start, end);
  }

  private fitAt(i: number, col: number, span: number): BoxFit | null {
    const sides = sidesOf(col, span, this.frame.tier.columns);
    // A run before the table's origin is solved once, uncached: only its own rows ask for it.
    if (i < this.origin) {
      const item = this.items[i];
      return (item && fitBox(item, boxWidth(this.frame, col, span), this.frame, sides)) ?? null;
    }
    const key = ((i - this.origin) * SLOTS + col) * SLOTS + span;
    if (key >= this.fits.length) this.grow(i);
    const known = this.fits[key];
    if (known !== undefined) return known;
    const item = this.items[i];
    const fit = (item && fitBox(item, boxWidth(this.frame, col, span), this.frame, sides)) ?? null;
    this.fits[key] = fit;
    return fit;
  }

  private grow(i: number): void {
    const blocks = Math.min(this.items.length - this.origin, Math.max(2 * (i - this.origin + 1), 2 * this.fits.length / (SLOTS * SLOTS)));
    const fits = new Array<BoxFit | null | undefined>(blocks * SLOTS * SLOTS);
    this.fits.forEach((fit, key) => { fits[key] = fit; });
    this.fits = fits;
  }

  /** A ratio row box's fit at a pixel width, cached by (block, width, sides). */
  private splitFitAt(i: number, width: number, sides: number): BoxFit | null {
    const key = ((i - this.origin) * 4096 + width) * 4 + sides;
    const known = this.splitFits.get(key);
    if (known !== undefined) return known;
    const item = this.items[i];
    const fit = (item && fitBox(item, width, this.frame, sides)) ?? null;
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

  private evaluate(start: number, end: number, plan: LanePlan, place: Composition, fixed: number, bound: number, modes: RowModes): RowChoice | undefined {
    const widths = this.widthsOf(plan, place);
    if (!widths) return undefined;
    const { spans, split } = place;
    const columns = this.frame.tier.columns;
    let cost = fixed;
    let col = plan.first;
    const fits: BoxFit[] = [];
    for (let i = start; i < end; i++) {
      const span = spans[i - start] ?? 0;
      const fit = split === 0 ? this.fitAt(i, col, span) : this.splitFitAt(i, widths[i - start] ?? 0, sidesOf(col, span, columns));
      const item = this.items[i];
      if (!fit || !item) return undefined;
      cost += fit.fixed + hintCost(item, span, this.frame);
      if (cost >= bound) return undefined;
      fits.push(fit);
      col += span;
    }
    return finishRow(fits, cost, this.frame.preset.baseline, { lane: plan.lane, spans, split }, bound, modes);
  }

  /** The lane plans of the rows `first` starts: the page's, or those of its own variant (SPEC 2.6). */
  private plansFor(first: Prepared | undefined): readonly LanePlan[] {
    return first?.variant === undefined ? this.lanes : lanePlans(this.frame, rowProfile(first, this.frame));
  }

  /** The cheapest feasible row for blocks start..end-1 that costs less than `bound`; ties keep the first in tie-break order. */
  best(start: number, end: number, bound = Number.POSITIVE_INFINITY): RowChoice | undefined {
    const count = end - start;
    if (count < 1 || count > MAX_ROW_BOXES) return undefined;
    const modes = rowModes(this.frame, this.items, start, end);
    if (!modes.top && !modes.centre) return undefined;
    const pair = pairCost(this.items, start, end, this.frame);
    const required = this.runs.range(start, end);
    let best: RowChoice | undefined;
    let limit = bound;
    for (const plan of this.plansFor(this.items[start])) {
      if (count > plan.columns || (plan.leastFixed[count] ?? 0) + pair >= limit) continue;
      if (!laneAllowed(this.frame, this.items[start], count, plan.lane)) continue;
      for (const place of plan.byCount[count] ?? []) {
        if (place.fixed + pair >= limit || !spansMatch(required, place.spans, place.split)) continue;
        const found = this.evaluate(start, end, plan, place, place.fixed + pair, limit, modes);
        if (found) {
          best = found;
          limit = found.cost;
        }
      }
    }
    return best;
  }
}
