/**
 * Writes the inputs of e2e/layout-04-incremental.cjs: the mixed sample page solved once, then edited through
 * the incremental API of createSolver (insert, delete, move, update). Each step's page.json and layout.json
 * go to <out-dir>/<step>/, and cases.json records, per edit, whether the layout equals a full solve of the
 * edited page byte for byte, whether applying the edit's diff to the previous rows gives the new rows, how
 * many row instances the diff replaced, and the edit time. It also runs an insert-then-delete on a
 * 999-block random page (1,000 blocks after the insert, the page limit) and checks a 1,001st is refused.
 *
 *   tsx scripts/layout/e2e/edit-cases.ts <out-dir>
 *
 * It uses the solver only; the e2e script checks every layout with the verifier's CLI.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LayoutError, createSolver, serializeLayout, solve, type EditResult, type Layout, type LayoutPage } from '@layout-synth/layout';
import { randomPage } from '../../../packages/layout/test/random-page.ts';
import { samplePage } from './sample-page.ts';

export interface EditCase {
  step: string;
  edit: string;
  block: string;
  rows: number;
  replaced: number;
  inserted: number;
  ms: number;
  equalsFullSolve: boolean;
  diffApplies: boolean;
}

const INSERTED = { id: 'inserted', kind: 'image', src: 'inserted.jpg', alt: 'An inserted picture', aspect: [4, 3], cropTolerance: 10 };
const LONGER = 'Short notes pair up. This one grew longer after an edit, so its row is re-solved and nothing else moves.';

function write(dir: string, step: string, page: LayoutPage, layout: Layout): void {
  mkdirSync(join(dir, step), { recursive: true });
  writeFileSync(join(dir, step, 'page.json'), JSON.stringify(page));
  writeFileSync(join(dir, step, 'layout.json'), serializeLayout(layout));
}

function applyDiff(before: Layout, result: EditResult): boolean {
  const rows = [...before.rows];
  for (const d of result.diff) rows.splice(d.index, d.deleteCount, ...d.rows);
  return JSON.stringify(rows) === JSON.stringify(result.layout.rows);
}

/** Runs one edit, writes its output and records the checks. */
function record(dir: string, step: string, edit: string, block: string, before: Layout, run: () => EditResult, page: () => LayoutPage): EditCase {
  const start = performance.now();
  const result = run();
  const ms = Math.round((performance.now() - start) * 10) / 10;
  write(dir, step, page(), result.layout);
  return {
    step, edit, block, rows: result.layout.rows.length, ms,
    replaced: result.diff.reduce((n, d) => n + d.deleteCount, 0),
    inserted: result.diff.reduce((n, d) => n + d.rows.length, 0),
    equalsFullSolve: serializeLayout(result.layout) === serializeLayout(solve(page())),
    diffApplies: applyDiff(before, result),
  };
}

function sampleEdits(dir: string): { base: string; cases: EditCase[] } {
  const solver = createSolver(samplePage('golden'));
  const base = solver.layout();
  write(dir, 'before', solver.page, base);
  const at = solver.page.blocks.findIndex((b) => b.id === 'note');
  const inserted = record(dir, 'inserted', `insert an image at index ${at}`, 'inserted', base, () => solver.insert(at, INSERTED), () => solver.page);
  const afterInsert = solver.layout();
  const deleted = record(dir, 'deleted', `delete index ${at}`, 'inserted', afterInsert, () => solver.delete(at), () => solver.page);
  const from = solver.page.blocks.findIndex((b) => b.id === 'square');
  const moved = record(dir, 'moved', `move index ${from} to 2`, 'square', solver.layout(), () => solver.move(from, 2), () => solver.page);
  const note = solver.page.blocks.findIndex((b) => b.id === 'note');
  const block = { ...solver.page.blocks[note], text: LONGER };
  const updated = record(dir, 'updated', `update index ${note} with longer text`, 'note', solver.layout(), () => solver.update(note, block), () => solver.page);
  return { base: serializeLayout(base), cases: [inserted, deleted, moved, updated] };
}

interface BigRun {
  blocks: number;
  solveMs: number;
  insertMs: number;
  deleteMs: number;
  identical: boolean;
  overLimit: string;
}

/** The 1,000th block is allowed (the page limit); a 1,001st is refused. */
function insertOverLimit(solver: ReturnType<typeof createSolver>): string {
  try {
    solver.insert(0, { ...INSERTED, id: 'one-too-many' });
    return 'accepted';
  } catch (e) {
    if (e instanceof LayoutError) return e.code;
    throw e;
  }
}

function bigIdentity(): BigRun {
  let start = performance.now();
  const solver = createSolver(randomPage(2026, 999, 60, { kind: 'golden' }));
  const before = serializeLayout(solver.layout());
  const solveMs = Math.round(performance.now() - start);
  start = performance.now();
  solver.insert(500, INSERTED);
  const insertMs = Math.round(performance.now() - start);
  const blocks = solver.page.blocks.length;
  const overLimit = insertOverLimit(solver);
  start = performance.now();
  const after = serializeLayout(solver.delete(500).layout);
  const deleteMs = Math.round(performance.now() - start);
  return { blocks, solveMs, insertMs, deleteMs, identical: after === before, overLimit };
}

function main(): void {
  const dir = process.argv[2];
  if (!dir) throw new Error('usage: edit-cases.ts <out-dir>');
  const { base, cases } = sampleEdits(dir);
  const baseIsFullSolve = serializeLayout(solve(samplePage('golden'))) === base;
  writeFileSync(join(dir, 'cases.json'), JSON.stringify({ cases, baseIsFullSolve, big: bigIdentity() }, null, 2));
}

main();
