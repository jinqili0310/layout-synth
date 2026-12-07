/**
 * Row-break search at one width (docs/layout/COST.md): headings are hard breaks, and each run of blocks
 * between them is solved by best[i] = min over k of best[i - k] + bestRow(i - k .. i - 1).
 */
import { MAX_ROW_BOXES } from './cost';
import { LayoutError } from './errors';
import type { WidthFrame } from './frame';
import type { Prepared } from './prepare';
import { bestRow, headingRow, type RowChoice } from './row';

export interface RowPlan {
  start: number;
  end: number;
  choice: RowChoice;
}

/**
 * Optimal rows for blocks start..end-1 (no headings among them). k ascends and only a strictly cheaper
 * total replaces the current best, so among equal-cost layouts the one with the shorter last row wins,
 * recursively. The bound passed to bestRow only discards rows that could not win, so it never changes
 * the result.
 */
function solveRun(frame: WidthFrame, items: readonly Prepared[], start: number, end: number): RowPlan[] {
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
      const row = bestRow({ frame, items, start: start + i - k, end: start + i }, current - before);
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
  const plans: RowPlan[] = [];
  let runStart = 0;
  items.forEach((item, i) => {
    if (item.kind !== 'heading') return;
    plans.push(...solveRun(frame, items, runStart, i));
    plans.push({ start: i, end: i + 1, choice: headingRow(frame, item) });
    runStart = i + 1;
  });
  plans.push(...solveRun(frame, items, runStart, items.length));
  return plans;
}
