/**
 * Row-break search at one width (docs/layout/COST.md): headings, menu bars and footers are hard breaks, and
 * each run of blocks between them is solved by best[i] = min over k of best[i - k] + the cheapest row on blocks i - k .. i - 1.
 */
import { MAX_ROW_BOXES } from './cost';
import { LayoutError } from './errors';
import type { WidthFrame } from './frame';
import type { Prepared } from './prepare';
import { aloneRow, type RowChoice } from './row';
import { RowTable } from './rowTable';

export interface RowPlan {
  start: number;
  end: number;
  choice: RowChoice;
}

/**
 * Optimal rows for blocks start..end-1 (no blocks that stand alone among them). k ascends and only a strictly cheaper
 * total replaces the current best, so among equal-cost layouts the one with the shorter last row wins,
 * recursively. The bound passed to RowTable.best only discards rows that could not win, so it never changes
 * the result.
 */
function solveRun(table: RowTable, start: number, end: number): RowPlan[] {
  const n = end - start;
  const best = new Float64Array(n + 1).fill(Number.POSITIVE_INFINITY);
  const choice: (RowChoice | undefined)[] = new Array<RowChoice | undefined>(n + 1);
  const from = new Int32Array(n + 1);
  best[0] = 0;
  for (let i = 1; i <= n; i++) {
    for (let k = 1; k <= Math.min(MAX_ROW_BOXES, i); k++) {
      const before = best[i - k] ?? Number.POSITIVE_INFINITY;
      const current = best[i] ?? Number.POSITIVE_INFINITY;
      if (before === Number.POSITIVE_INFINITY || before >= current) continue;
      const row = table.best(start + i - k, start + i, current - before);
      if (!row) continue;
      best[i] = before + row.cost;
      choice[i] = row;
      from[i] = i - k;
    }
  }
  return backtrack(choice, from, start, n);
}

function backtrack(choice: readonly (RowChoice | undefined)[], from: Int32Array, start: number, n: number): RowPlan[] {
  const plans: RowPlan[] = [];
  for (let i = n; i > 0; i = from[i] ?? 0) {
    const row = choice[i];
    if (!row) throw new LayoutError('layout.infeasible', `no feasible row ends at block index ${start + i - 1}`);
    plans.push({ start: start + (from[i] ?? 0), end: start + i, choice: row });
  }
  return plans.reverse();
}

/** All rows of the page at the frame's width, top to bottom. */
export function searchRows(frame: WidthFrame, items: readonly Prepared[]): RowPlan[] {
  const table = new RowTable(frame, items);
  const plans: RowPlan[] = [];
  let runStart = 0;
  items.forEach((item, i) => {
    if (!item.alone) return;
    plans.push(...solveRun(table, runStart, i));
    const choice = aloneRow(frame, items, i);
    if (!choice) throw new LayoutError('layout.infeasible', `block "${item.id}" does not fit the full lane at width ${frame.w}`);
    plans.push({ start: i, end: i + 1, choice });
    runStart = i + 1;
  });
  plans.push(...solveRun(table, runStart, items.length));
  return plans;
}
