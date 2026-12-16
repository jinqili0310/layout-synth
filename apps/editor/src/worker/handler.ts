/**
 * The worker's logic, apart from the worker global so it can be tested directly: one solver per loaded page,
 * edits through its incremental API (only the row diff goes back), and the independent verifier on request.
 */
import { createSolver, type Layout, type Solver } from '@layout-synth/layout';
import { buildReport, verify, verifyFormStates, type Report } from '@layout-synth/layout-verify';
import type { WorkerReply, WorkerRequest } from './protocol';

export interface SolverHost {
  handle(request: WorkerRequest): WorkerReply;
}

const MAX_VIOLATIONS = 50;

/**
 * The check of the page as laid out, plus each other state of its forms with conditions (SPEC 2.5, Forms), each
 * laid out by the solver; `states` counts the states checked.
 */
function verifyAll(solver: Solver, scope?: 'drawn'): { report: Report; states: number } {
  const page = solver.page;
  const drawn = verify(page, solver.layout(), { maxViolations: MAX_VIOLATIONS });
  if (scope === 'drawn' || !page.blocks.some((b) => b.kind === 'form' && b.fields.some((e) => typeof e !== 'string' && e.when))) return { report: drawn, states: 1 };
  const applied = page.blocks.map((b) => JSON.stringify(b));
  // Each state differs from the page only in its forms, so it is laid out by re-solving near them.
  const toState = (blocks: readonly unknown[]) => {
    let layout: Layout | undefined;
    blocks.forEach((block, i) => {
      const text = JSON.stringify(block);
      if (text === applied[i]) return;
      applied[i] = text;
      layout = solver.update(i, block).layout;
    });
    return layout ?? solver.layout();
  };
  const all = verifyFormStates(page, (projected) => toState(projected.blocks), { maxViolations: MAX_VIOLATIONS });
  toState(page.blocks);
  const others = all.states.slice(0, -1).flatMap((s) => s.violations);
  if (others.length === 0) return { report: drawn, states: all.states.length };
  return { report: buildReport([...drawn.violations, ...others], MAX_VIOLATIONS), states: all.states.length };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function createSolverHost(now: () => number = () => performance.now()): SolverHost {
  let solver: Solver | undefined;

  function run(request: WorkerRequest, current: Solver | undefined): WorkerReply {
    const start = now();
    if (request.type === 'load') {
      solver = createSolver(request.page);
      return { id: request.id, type: 'loaded', layout: solver.layout(), ms: now() - start };
    }
    if (!current) return { id: request.id, type: 'failed', message: 'no page is loaded' };
    if (request.type === 'verify') {
      return { id: request.id, type: 'verified', ...verifyAll(current, request.scope), ms: now() - start };
    }
    const { edit } = request;
    const result = edit.kind === 'move' ? current.move(edit.from, edit.to) : current.splice(edit.index, edit.deleteCount, edit.blocks);
    return { id: request.id, type: 'edited', diff: result.diff, ms: now() - start };
  }

  return {
    handle(request) {
      try {
        return run(request, solver);
      } catch (error) {
        if (request.type === 'load') solver = undefined;
        return { id: request.id, type: 'failed', message: messageOf(error) };
      }
    },
  };
}
