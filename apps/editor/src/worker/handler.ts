/**
 * The worker's logic, apart from the worker global so it can be tested directly: one solver per loaded page,
 * edits through its incremental API (only the row diff goes back), and the independent verifier on request.
 */
import { createSolver, type Solver } from '@layout-synth/layout';
import { verify } from '@layout-synth/layout-verify';
import type { WorkerReply, WorkerRequest } from './protocol';

export interface SolverHost {
  handle(request: WorkerRequest): WorkerReply;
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
      const report = verify(current.page, current.layout(), { maxViolations: 50 });
      return { id: request.id, type: 'verified', report, ms: now() - start };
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
