/**
 * The fuzz run (docs/layout/COST.md section 7): random pages are solved, checked by the independent verifier at
 * every width from 320 to 2560 (which includes the device table's image cap), and edited to check that an edit
 * and its undo give back the byte-identical layout and that an edit equals a full solve of the edited page. The
 * edits are inserts, deletes, updates, a move there and back and a splice and its undo; edit blocks carry hints.
 * Pages and layouts are passed to the verifier as the objects the solver returned, not re-read from JSON.
 */
import { pageStates, projectPage, verify } from '@layout-synth/layout-verify';
import { LIMITS } from '../../src/data';
import { createSolver, serializeLayout, solve, type Block, type LayoutPage, type Solver } from '../../src/index';
import { fuzzPage, randomBlock, seededRandom, type BlockMix, type Random } from './pages';

export interface FuzzOptions {
  seed: number;
  pages: number;
  maxBlocks: number;
  /** Called after each page, for progress output. */
  onPage?: (result: PageResult) => void;
}

export interface PageResult {
  index: number;
  blocks: number;
  headings: number;
  images: number;
  composites: number;
  heuristic: string;
  density: string;
  /** The page's spacing offsets, e.g. "margin -1, rowGap 2"; empty without. */
  spacing: string;
  /** The page's fonts, e.g. "display lora, body dm-sans"; empty without. */
  fonts: string;
  instances: number;
  bytes: number;
  solveMs: number;
  verifyMs: number;
  violations: Record<string, number>;
  editMs: number[];
  /** Edits by kind; a move counts once, an undo counts as an edit of its own kind. */
  edits: Record<EditKind, number>;
  /** Edit-and-undo pairs checked for the identical layout, and those that did not give it back. */
  identityChecks: number;
  identityFailures: string[];
  /** Edit states compared with a full solve of the edited page, and those that differed. */
  fullSolveChecks: number;
  fullSolveFailures: string[];
  /** Form visibility states checked beyond the all-shown page (SPEC 2.5, Forms), and whether each form's were all of them. */
  formStates: number;
  formStatesExact: boolean;
}

export type EditKind = 'insert' | 'delete' | 'update' | 'move' | 'splice';

const IDENTITY_CHECKS = 3;
const MIX: BlockMix = { headings: 0.1, images: 0.3, composites: 0.2, bounds: 0.2, hints: 0.3 };
const SPLICE_MAX = 4;

const kindCount = (page: LayoutPage, kind: Block['kind']) => page.blocks.filter((block) => block.kind === kind).length;

function timed<T>(times: number[], action: () => T): T {
  const started = performance.now();
  const result = action();
  times.push(performance.now() - started);
  return result;
}

/** A timed edit, counted by kind. */
function edit<T>(result: PageResult, kind: EditKind, action: () => T): T {
  result.edits[kind]++;
  return timed(result.editMs, action);
}

/** An edit and its undo: an insert and a delete, or on a full page a delete and a re-insert, or an update and its restore. */
function editAndUndo(solver: Solver, next: Random, check: number, result: PageResult): string {
  const n = solver.page.blocks.length;
  const index = Math.floor(next() * (n + 1));
  const fresh = randomBlock(next, `fuzz-${check}`, MIX);
  if (check % 3 === 2 && n > 0) {
    const at = Math.min(index, n - 1);
    const old = solver.page.blocks[at];
    if (!old) throw new Error(`no block at ${at}`);
    edit(result, 'update', () => solver.update(at, { ...fresh, id: old.id }));
    edit(result, 'update', () => solver.update(at, old));
    return `update ${at} and restore`;
  }
  if (n < LIMITS.maxBlocks) {
    edit(result, 'insert', () => solver.insert(index, fresh));
    edit(result, 'delete', () => solver.delete(index));
    return `insert at ${index} and delete`;
  }
  const at = Math.min(index, n - 1);
  const old = solver.page.blocks[at];
  if (!old) throw new Error(`no block at ${at}`);
  edit(result, 'delete', () => solver.delete(at));
  edit(result, 'insert', () => solver.insert(at, old));
  return `delete ${at} and re-insert`;
}

/** Splice arguments within the page and the block limit: 1 to 4 blocks replaced by 1 to 4 fresh ones (0 on an empty page). */
function spliceArgs(n: number, next: Random): { index: number; deleteCount: number; blocks: Block[] } {
  const index = Math.floor(next() * (n < LIMITS.maxBlocks ? n + 1 : n));
  const deleteCount = n > index ? 1 + Math.floor(next() * Math.min(SPLICE_MAX, n - index)) : 0;
  const room = Math.min(SPLICE_MAX, LIMITS.maxBlocks - n + deleteCount);
  const count = room > 0 ? 1 + Math.floor(next() * room) : 0;
  return { index, deleteCount, blocks: Array.from({ length: count }, (_, i) => randomBlock(next, `fuzz-splice-${i}`, MIX)) };
}

/**
 * A move there and a splice, compared with a full solve of the edited page; then the splice is undone (back to the
 * moved layout) and the move is undone (back to the original), each compared byte for byte.
 */
function moveAndSplice(solver: Solver, original: string, next: Random, result: PageResult): void {
  const n = solver.page.blocks.length;
  const from = Math.floor(next() * n);
  const to = Math.floor(next() * n);
  const moving = n >= 2;
  const moved = moving ? serializeLayout(edit(result, 'move', () => solver.move(from, to)).layout) : original;
  const { index, deleteCount, blocks } = spliceArgs(solver.page.blocks.length, next);
  const removed = solver.page.blocks.slice(index, index + deleteCount);
  const spliced = edit(result, 'splice', () => solver.splice(index, deleteCount, blocks));
  const what = `${moving ? `move ${from} to ${to}, ` : ''}splice(${index}, ${deleteCount}, ${blocks.length} blocks)`;
  result.fullSolveChecks++;
  if (serializeLayout(spliced.layout) !== serializeLayout(solve(solver.page))) result.fullSolveFailures.push(what);
  result.identityChecks++;
  const unspliced = edit(result, 'splice', () => solver.splice(index, blocks.length, removed));
  if (serializeLayout(unspliced.layout) !== moved) result.identityFailures.push(`splice(${index}, ${deleteCount}, ${blocks.length} blocks) and undo`);
  if (!moving) return;
  result.identityChecks++;
  const back = edit(result, 'move', () => solver.move(to, from));
  if (serializeLayout(back.layout) !== original) result.identityFailures.push(`move ${from} to ${to} and back`);
}

function checkEdits(page: LayoutPage, original: string, solver: Solver, next: Random, result: PageResult): void {
  for (let check = 0; check < IDENTITY_CHECKS; check++) {
    const what = editAndUndo(solver, next, check, result);
    result.identityChecks++;
    if (serializeLayout(solver.layout()) !== original) result.identityFailures.push(what);
  }
  moveAndSplice(solver, original, next, result);
  const n = page.blocks.length;
  const at = Math.floor(next() * n);
  const fresh = randomBlock(next, 'fuzz-full', MIX);
  const edited = edit(result, n > 0 ? 'update' : 'insert', () => (n > 0 ? solver.update(at, fresh) : solver.insert(0, fresh)));
  result.fullSolveChecks++;
  if (serializeLayout(edited.layout) !== serializeLayout(solve(solver.page))) result.fullSolveFailures.push(n > 0 ? `update ${at}` : 'insert 0');
}

const addCounts = (into: Record<string, number>, counts: Readonly<Record<string, number | undefined>>) => {
  for (const [code, n] of Object.entries(counts)) into[code] = (into[code] ?? 0) + (n ?? 0);
};

/**
 * Each conditional form's visibility states, one form at a time with the others all shown (the page's own product
 * of states would take hours on the largest pages): the solver lays out the projected form as an incremental update,
 * the verifier checks the whole page at every width, and restoring the form must give back the identical layout.
 */
function checkFormStates(page: LayoutPage, original: string, result: PageResult): void {
  const solver = createSolver(page);
  for (const [at, block] of page.blocks.entries()) {
    if (block.kind !== 'form') continue;
    const { states, exact } = pageStates({ ...page, blocks: [block] });
    result.formStatesExact &&= exact;
    const hiding = states.filter((s) => (s.get(block.id)?.length ?? 0) > 0);
    for (const state of hiding) {
      const [projected] = projectPage({ ...page, blocks: [block] }, state).blocks;
      if (!projected) continue;
      const layout = edit(result, 'update', () => solver.update(at, projected)).layout;
      result.formStates++;
      addCounts(result.violations, verify(solver.page, layout, { maxViolations: 20 }).counts);
    }
    if (hiding.length === 0) continue;
    result.identityChecks++;
    const back = edit(result, 'update', () => solver.update(at, block));
    if (serializeLayout(back.layout) !== original) result.identityFailures.push(`form ${block.id} states and restore`);
  }
}

export function runPage(seed: number, index: number, maxBlocks: number): PageResult {
  const page = fuzzPage(seed, index, maxBlocks);
  const solveTimes: number[] = [];
  const solver = createSolver(page);
  const layout = timed(solveTimes, () => solver.layout());
  const verifyTimes: number[] = [];
  const report = timed(verifyTimes, () => verify(page, layout, { maxViolations: 20 }));
  const original = serializeLayout(layout);
  const heuristic = page.heuristic.kind === 'golden' ? 'golden' : page.heuristic.ratio;
  const result: PageResult = {
    index, blocks: page.blocks.length, headings: kindCount(page, 'heading'), images: kindCount(page, 'image'),
    composites: page.blocks.length - kindCount(page, 'heading') - kindCount(page, 'image') - kindCount(page, 'text'), heuristic, density: page.density ?? 'normal',
    spacing: Object.entries(page.spacing ?? {}).map(([role, step]) => `${role} ${step}`).join(', '),
    fonts: Object.entries(page.fonts ?? {}).map(([role, id]) => `${role} ${id}`).join(', '),
    instances: layout.rows.length, bytes: Buffer.byteLength(original), solveMs: solveTimes[0] ?? 0, verifyMs: verifyTimes[0] ?? 0,
    violations: { ...report.counts } as Record<string, number>, editMs: [],
    edits: { insert: 0, delete: 0, update: 0, move: 0, splice: 0 }, identityChecks: 0, identityFailures: [], fullSolveChecks: 0, fullSolveFailures: [], formStates: 0, formStatesExact: true,
  };
  checkFormStates(page, original, result);
  checkEdits(page, original, solver, seededRandom(Math.imul(seed, 7_919) + index), result);
  return result;
}

export function runFuzz(options: FuzzOptions): PageResult[] {
  const results: PageResult[] = [];
  for (let index = 0; index < options.pages; index++) {
    const result = runPage(options.seed, index, options.maxBlocks);
    results.push(result);
    options.onPage?.(result);
  }
  return results;
}
