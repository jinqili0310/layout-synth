/**
 * The row search for every distinct search key at once (docs/layout/COST.md section 5): widths whose
 * searchKey is equal share one dynamic program over the whole page. Its state is kept so an edit can resume
 * it (edit.ts) instead of starting again.
 *
 * Over the whole page, best[i] is the least cost of blocks 0..i-1; the row of a block that stands alone (a
 * heading, menu bar or footer) is forced (best[i] = best[i - 1] + its cost) and no row crosses one. This is the per-run search of search.ts with every value of a
 * run shifted by the same integer, so comparisons, tie-breaks and choices are the same.
 */
import { LANE_ORDER, MAX_WIDTH, MIN_WIDTH, type LaneName, type PresetData } from './data';
import { MAX_ROW_BOXES, type CostProfile } from './cost';
import type { Composition } from './types.generated';
import { LayoutError } from './errors';
import { frameAt, searchKey, type WidthFrame } from './frame';
import { aloneRow, type RowChoice } from './row';
import type { RowTable } from './rowTable';

/** Consecutive widths that share a search key. */
export interface WidthRun {
  from: number;
  to: number;
  key: number;
}

export interface KeyTable {
  /** One frame per distinct key: the frame at the first width with that key. */
  frames: WidthFrame[];
  runs: WidthRun[];
}

export function buildKeyTable(preset: PresetData, profile: CostProfile, composition: Composition = 'calm'): KeyTable {
  const index = new Map<string, number>();
  const frames: WidthFrame[] = [];
  const runs: WidthRun[] = [];
  for (let w = MIN_WIDTH; w <= MAX_WIDTH; w++) {
    const frame = frameAt(preset, w, profile, composition);
    // The tier is part of the key so that a run never crosses a tier: boxes take their columns and font sizes from it.
    const text = `${preset.tiers.indexOf(frame.tier)}|${searchKey(frame)}`;
    let key = index.get(text);
    if (key === undefined) {
      key = frames.length;
      index.set(text, key);
      frames.push(frame);
    }
    const last = runs.at(-1);
    if (last && last.key === key) last.to = w;
    else runs.push({ from: w, to: w, key });
  }
  return { frames, runs };
}

const SPAN_IDS = new Map<readonly number[], number>();
const SPAN_LIST: (readonly number[])[] = [];

/** A small integer for a spans array. Rows only use the cached arrays of compositions(), so identity is enough. */
function spansId(spans: readonly number[]): number {
  const known = SPAN_IDS.get(spans);
  if (known !== undefined) return known;
  SPAN_IDS.set(spans, SPAN_LIST.length);
  SPAN_LIST.push(spans);
  return SPAN_LIST.length - 1;
}

export function spansOf(id: number): readonly number[] {
  const spans = SPAN_LIST[id];
  if (!spans) throw new LayoutError('layout.data', `unknown spans id ${id}`);
  return spans;
}

/**
 * The search's state for one key over a page of n blocks. Index i describes the best row ending before
 * block i: meta = k | lane << 3 | (split + 2) << 5 | align << 8 (k blocks, 0 when no row can end there; split as
 * in SPEC 3.6; align 1 on a centred row, SPEC 2.8),
 * its height and spans, and whether
 * it is on the chosen path from n down to 0.
 */
export interface KeyState {
  n: number;
  best: Float64Array;
  meta: Uint16Array;
  height: Int32Array;
  spans: Uint16Array;
  onPath: Uint8Array;
}

export function emptyState(n: number): KeyState {
  return {
    n, best: new Float64Array(n + 1), meta: new Uint16Array(n + 1), height: new Int32Array(n + 1),
    spans: new Uint16Array(n + 1), onPath: new Uint8Array(n + 1),
  };
}

export function rowCount(state: KeyState, i: number): number {
  return (state.meta[i] ?? 0) & 7;
}

export function laneAt(state: KeyState, i: number): LaneName {
  return LANE_ORDER[((state.meta[i] ?? 0) >> 3) & 3] ?? 'text';
}

export function splitAt(state: KeyState, i: number): number {
  return (((state.meta[i] ?? 0) >> 5) & 7) - 2;
}

export function alignAt(state: KeyState, i: number): boolean {
  return ((state.meta[i] ?? 0) >> 8) === 1;
}

function record(state: KeyState, i: number, k: number, row: RowChoice): void {
  state.meta[i] = k | (LANE_ORDER.indexOf(row.lane) << 3) | ((row.split + 2) << 5) | (row.align ? 256 : 0);
  state.height[i] = row.height;
  state.spans[i] = spansId(row.spans);
}

/** best[i] and its row, from best[i - 4 .. i - 1]: the recurrence of search.ts, with the same tie-break. */
export function step(state: KeyState, i: number, table: RowTable): void {
  const { items } = table;
  const last = items[i - 1];
  if (last?.alone) {
    const row = aloneRow(table.frame, items, i - 1);
    state.best[i] = row ? (state.best[i - 1] ?? Number.POSITIVE_INFINITY) + row.cost : Number.POSITIVE_INFINITY;
    if (row) record(state, i, 1, row);
    else state.meta[i] = 0;
    return;
  }
  let best = Number.POSITIVE_INFINITY;
  let chosen: RowChoice | undefined;
  let chosenK = 0;
  for (let k = 1; k <= MAX_ROW_BOXES && i - k >= 0; k++) {
    if (k > 1 && items[i - k]?.alone) break;
    const before = state.best[i - k] ?? Number.POSITIVE_INFINITY;
    if (before === Number.POSITIVE_INFINITY || before >= best) continue;
    const row = table.best(i - k, i, best - before);
    if (!row) continue;
    best = before + row.cost;
    chosen = row;
    chosenK = k;
  }
  state.best[i] = best;
  if (chosen) record(state, i, chosenK, chosen);
  else state.meta[i] = 0;
}

/** Marks the chosen path from node `top` down to (not including) node `bottom`. */
export function markPath(state: KeyState, top: number, bottom: number): void {
  for (let i = top; i > bottom;) {
    const k = rowCount(state, i);
    if (k === 0) throw new LayoutError('layout.infeasible', `no feasible row ends at block index ${i - 1}`);
    state.onPath[i] = 1;
    i -= k;
  }
}

/** The search for one key over the whole page, from scratch. */
export function solveKey(table: RowTable, n: number): KeyState {
  const state = emptyState(n);
  for (let i = 1; i <= n; i++) step(state, i, table);
  markPath(state, n, 0);
  state.onPath[0] = 1;
  return state;
}

/** A row of the chosen path: blocks start..start+count-1. */
export interface PathRow {
  start: number;
  count: number;
  lane: LaneName;
  spans: number;
  split: number;
  align: boolean;
  height: number;
}

/** The path's rows whose first block is in [a, b), top to bottom. */
export function pathRows(state: KeyState, a: number, b: number): PathRow[] {
  const rows: PathRow[] = [];
  const top = Math.min(state.n, b - 1 + MAX_ROW_BOXES);
  for (let e = a + 1; e <= top; e++) {
    if (state.onPath[e] !== 1) continue;
    const count = rowCount(state, e);
    const start = e - count;
    if (start < a || start >= b) continue;
    rows.push({ start, count, lane: laneAt(state, e), spans: state.spans[e] ?? 0, split: splitAt(state, e), align: alignAt(state, e), height: state.height[e] ?? 0 });
  }
  return rows;
}
