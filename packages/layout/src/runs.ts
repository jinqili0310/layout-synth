/**
 * Runs of matching surfaces (SPEC 3.7, `run.span`): consecutive cards, prices or big numbers without a `span` of
 * their own all take one span at a width, so a lone member on a wrapped row is as wide as its siblings. The span
 * of each run is chosen before the row search, by solving the run alone once per candidate span.
 */
import { MAX_ROW_BOXES } from './cost';
import type { WidthFrame } from './frame';
import type { Prepared } from './prepare';
import type { RowChoice } from './row';

const RUN_KINDS: ReadonlySet<string> = new Set(['card', 'price', 'number']);
const SURFACE_KINDS: ReadonlySet<string> = new Set(['card', 'price']);

/** The run kind of a block: card, price or number without a span of its own; undefined for every other block. */
export function runKind(item: Prepared | undefined): string | undefined {
  return item?.kind === 'composite' && !item.resized && RUN_KINDS.has(item.block) ? item.block : undefined;
}

/** First and exclusive last index of the chain of same-kind run blocks through i ([i, i + 1) when i is in none). */
export function chainAt(items: readonly Prepared[], i: number): [number, number] {
  const kind = runKind(items[i]);
  if (kind === undefined) return [i, i + 1];
  let a = i;
  while (a > 0 && runKind(items[a - 1]) === kind) a--;
  let b = i + 1;
  while (b < items.length && runKind(items[b]) === kind) b++;
  return [a, b];
}

/** A row of two or more boxes that are all cards or prices: its boxes may leave two lines of slack (SPEC 6.5). */
export function surfaceRow(items: readonly Prepared[], start: number, end: number): boolean {
  if (end - start < 2) return false;
  for (let i = start; i < end; i++) {
    const item = items[i];
    if (item?.kind !== 'composite' || !SURFACE_KINDS.has(item.block)) return false;
  }
  return true;
}

/** The spans a run member can take in rows of members only: a lane's columns split evenly into one to four. */
function candidates(frame: WidthFrame): number[] {
  const spans = new Set<number>();
  for (const { first, last } of Object.values(frame.tier.lanes)) {
    const columns = last - first + 1;
    for (let k = 1; k <= MAX_ROW_BOXES; k++) if (columns % k === 0) spans.add(columns / k);
  }
  return [...spans].sort((x, y) => y - x);
}

export type RowBest = (start: number, end: number, bound: number) => RowChoice | undefined;

/** The span each block must take at one frame: 0 when free. Runs are solved the first time a member is asked for. */
export class RunSpans {
  private readonly items: readonly Prepared[];
  private readonly frame: WidthFrame;
  private readonly best: RowBest;
  private readonly required: Int16Array;
  private force: { a: number; b: number; span: number } | undefined;

  constructor(frame: WidthFrame, items: readonly Prepared[], best: RowBest) {
    this.frame = frame;
    this.items = items;
    this.best = best;
    this.required = new Int16Array(items.length).fill(-1);
  }

  at(i: number): number {
    const force = this.force;
    if (force && force.a <= i && i < force.b) return force.span;
    const known = this.required[i] ?? 0;
    if (known >= 0) return known;
    const [a, b] = chainAt(this.items, i);
    const span = b - a < 2 ? 0 : this.solve(a, b);
    this.required.fill(span, a, b);
    return span;
  }

  /**
   * The spans blocks start..end-1 must take, or undefined when none is bound: a positive span, 0 when free, or
   * -(first + 1) when the row holds the member's whole run (first is its first block), whose members then only
   * have to share one span.
   */
  range(start: number, end: number): number[] | undefined {
    let bound = false;
    const spans: number[] = [];
    for (let i = start; i < end; i++) {
      const whole = this.whole(i, start, end);
      const span = whole === undefined ? this.at(i) : -(whole + 1);
      spans.push(span);
      if (span !== 0) bound = true;
    }
    return bound ? spans : undefined;
  }

  /** The first block of block i's run when the run lies inside start..end-1 (a forced solve still holds it). */
  private whole(i: number, start: number, end: number): number | undefined {
    const force = this.force;
    if ((force && force.a <= i && i < force.b) || runKind(this.items[i]) === undefined) return undefined;
    const [a, b] = chainAt(this.items, i);
    return b - a >= 2 && start <= a && b <= end ? a : undefined;
  }

  /** The least-cost span for run a..b-1 solved alone; ties go to the wider span. */
  private solve(a: number, b: number): number {
    let chosen = 0;
    let least = Number.POSITIVE_INFINITY;
    for (const span of candidates(this.frame)) {
      this.force = { a, b, span };
      const cost = this.cost(a, b);
      this.force = undefined;
      if (cost < least) {
        least = cost;
        chosen = span;
      }
    }
    return chosen;
  }

  /** The search of search.ts over blocks a..b-1 alone. */
  private cost(a: number, b: number): number {
    const n = b - a;
    const best = new Float64Array(n + 1).fill(Number.POSITIVE_INFINITY);
    best[0] = 0;
    for (let i = 1; i <= n; i++) {
      for (let k = 1; k <= Math.min(MAX_ROW_BOXES, i); k++) {
        const before = best[i - k] ?? Number.POSITIVE_INFINITY;
        const current = best[i] ?? Number.POSITIVE_INFINITY;
        if (before === Number.POSITIVE_INFINITY || before >= current) continue;
        const row = this.best(a + i - k, a + i, current - before);
        if (row) best[i] = before + row.cost;
      }
    }
    return best[n] ?? Number.POSITIVE_INFINITY;
  }
}

/** Whether a placement gives each bound block its span, on columns (a ratio row never holds a bound block). */
export function spansMatch(required: readonly number[] | undefined, spans: readonly number[], split: number): boolean {
  if (!required) return true;
  if (split !== 0) return false;
  for (let i = 0; i < required.length; i++) {
    const span = required[i] ?? 0;
    if (span > 0 && spans[i] !== span) return false;
    // A run held whole by the row: each member takes the span of the run's first member in the row.
    if (span < 0 && spans[i] !== spans[required.indexOf(span)]) return false;
  }
  return true;
}
