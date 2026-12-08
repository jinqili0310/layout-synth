/**
 * The fuzz run (docs/layout/COST.md section 7): random pages are solved, checked by the independent verifier at
 * every width from 320 to 2560 (which includes the device table's image cap), and edited to check that an edit
 * and its undo give back the byte-identical layout and that an edit equals a full solve of the edited page.
 * Pages and layouts are passed to the verifier as the objects the solver returned, not re-read from JSON.
 */
import { verify } from '@layout-synth/layout-verify';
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
  instances: number;
  bytes: number;
  solveMs: number;
  verifyMs: number;
  violations: Record<string, number>;
  editMs: number[];
  /** Edit-and-undo pairs that did not give back the identical layout. */
  identityFailures: string[];
  /** Edits whose layout differed from a full solve of the edited page. */
  fullSolveFailures: string[];
}

const IDENTITY_CHECKS = 3;
const MIX: BlockMix = { headings: 0.1, images: 0.3, composites: 0.2, bounds: 0.2 };

const kindCount = (page: LayoutPage, kind: Block['kind']) => page.blocks.filter((block) => block.kind === kind).length;

function timed<T>(times: number[], action: () => T): T {
  const started = performance.now();
  const result = action();
  times.push(performance.now() - started);
  return result;
}

/** An edit and its undo: an insert and a delete, or on a full page a delete and a re-insert, or an update and its restore. */
function editAndUndo(solver: Solver, next: Random, check: number, times: number[]): string {
  const n = solver.page.blocks.length;
  const index = Math.floor(next() * (n + 1));
  const fresh = randomBlock(next, `fuzz-${check}`, MIX);
  if (check % 3 === 2 && n > 0) {
    const at = Math.min(index, n - 1);
    const old = solver.page.blocks[at];
    if (!old) throw new Error(`no block at ${at}`);
    timed(times, () => solver.update(at, { ...fresh, id: old.id }));
    timed(times, () => solver.update(at, old));
    return `update ${at} and restore`;
  }
  if (n < LIMITS.maxBlocks) {
    timed(times, () => solver.insert(index, fresh));
    timed(times, () => solver.delete(index));
    return `insert at ${index} and delete`;
  }
  const at = Math.min(index, n - 1);
  const old = solver.page.blocks[at];
  if (!old) throw new Error(`no block at ${at}`);
  timed(times, () => solver.delete(at));
  timed(times, () => solver.insert(at, old));
  return `delete ${at} and re-insert`;
}

function checkEdits(page: LayoutPage, original: string, solver: Solver, next: Random, result: PageResult): void {
  for (let check = 0; check < IDENTITY_CHECKS; check++) {
    const what = editAndUndo(solver, next, check, result.editMs);
    if (serializeLayout(solver.layout()) !== original) result.identityFailures.push(what);
  }
  const n = page.blocks.length;
  const at = Math.floor(next() * n);
  const fresh = randomBlock(next, 'fuzz-full', MIX);
  const edited = timed(result.editMs, () => (n > 0 ? solver.update(at, fresh) : solver.insert(0, fresh)));
  if (serializeLayout(edited.layout) !== serializeLayout(solve(solver.page))) result.fullSolveFailures.push(n > 0 ? `update ${at}` : 'insert 0');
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
    composites: page.blocks.length - kindCount(page, 'heading') - kindCount(page, 'image') - kindCount(page, 'text'), heuristic,
    instances: layout.rows.length, bytes: Buffer.byteLength(original), solveMs: solveTimes[0] ?? 0, verifyMs: verifyTimes[0] ?? 0,
    violations: { ...report.counts } as Record<string, number>, editMs: [], identityFailures: [], fullSolveFailures: [],
  };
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
