/**
 * `run.span` (SPEC 3.7 and 6.4): consecutive cards, prices or big numbers without a span of their own form a run,
 * and every member takes the span of the run's first member, outside ratio rows, at each width.
 */
import type { Block, Row } from '../types';
import type { Finding } from './structure';

const RUN_KINDS: ReadonlySet<string> = new Set(['card', 'price', 'number']);

function runKind(block: Block | undefined): string | undefined {
  if (!block || !RUN_KINDS.has(block.kind)) return undefined;
  return 'span' in block && block.span !== undefined ? undefined : block.kind;
}

/** The runs of a page, as lists of block ids, in page order; only runs of two or more. */
export function pageRuns(blocks: readonly Block[]): string[][] {
  const runs: string[][] = [];
  let current: string[] = [];
  let kind: string | undefined;
  for (const block of blocks) {
    const next = runKind(block);
    if (next === undefined || next !== kind) {
      if (current.length >= 2) runs.push(current);
      current = [];
    }
    kind = next;
    if (next !== undefined) current.push(block.id);
  }
  if (current.length >= 2) runs.push(current);
  return runs;
}

/** The run.span findings of the rows present at one width. */
export function checkRuns(runs: readonly string[][], rows: readonly Row[]): Finding[] {
  if (runs.length === 0) return [];
  const placed = new Map<string, { span: number; split: boolean }>();
  for (const row of rows) for (const box of row.boxes) placed.set(box.block, { span: box.span, split: (row.split ?? 0) !== 0 });
  const out: Finding[] = [];
  for (const run of runs) {
    const first = placed.get(run[0] ?? '');
    for (const id of run) {
      const box = placed.get(id);
      if (!box || !first) continue;
      if (box.split) out.push({ code: 'run.span', block: id, details: 'a member of a run sits in a ratio row' });
      else if (box.span !== first.span) out.push({ code: 'run.span', block: id, details: `span ${box.span}, the run's first member has ${first.span}` });
    }
  }
  return out;
}
