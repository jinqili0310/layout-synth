/**
 * Solves the picker's option pages one at a time on a worker of its own, so the editor's layout and the canvas
 * never wait for it. Each page is sent as the edit from the page before (worker/session.ts), so a section's
 * options cost about as much as editing that section. All the layouts come first, so the picker can show and
 * preview every option early; then each one is checked by the verifier in the same worker (on a big page a
 * check of the whole page costs several times its edit), so every layout the picker shows, and every frame it
 * previews on the canvas, gets a verdict. A new run or `stop` drops what the old one has not yet answered.
 */
import type { Layout, LayoutPage } from '@layout-synth/layout';
import { useCallback, useEffect, useRef } from 'react';
import { LayoutSession, workerChannel } from '../worker/session';

export interface SolvedPage {
  layout: Layout;
  /** From the page being sent to its layout arriving. */
  ms: number;
}

export interface OptionCallbacks {
  /** Each page's layout, in order (undefined when the worker failed on it). */
  onSolved(index: number, solved: SolvedPage | undefined): void;
  /** Then each solved page's verdict, in order: the verifier's violations (undefined when the check failed). */
  onVerified(index: number, violations: number | undefined): void;
}

export interface OptionSolver {
  run(pages: readonly LayoutPage[], callbacks: OptionCallbacks): void;
  /** Sends a page ahead of a run, so the run's pages arrive as edits from it; answers to it are not waited for. */
  warm(page: LayoutPage): void;
  stop(): void;
}

interface Worked {
  worker: Worker;
  session: LayoutSession;
  /** Called when the worker has answered every request sent. */
  idle: (() => void) | undefined;
}

/** Sends `page` and waits for its layout: the worker answers in order, so nothing pending means it is in. */
function solveOne(w: Worked, page: LayoutPage): Promise<SolvedPage | undefined> {
  const start = performance.now();
  const done = (): SolvedPage | undefined => {
    const state = w.session.current();
    return state.page === page && state.layout && !state.error ? { layout: state.layout, ms: performance.now() - start } : undefined;
  };
  w.session.sync(page);
  if (w.session.current().pending === 0) return Promise.resolve(done());
  return new Promise((resolve) => {
    w.idle = () => resolve(done());
  });
}

async function verifyOne(session: LayoutSession, page: LayoutPage): Promise<number | undefined> {
  try {
    const report = await session.verify(page, 'drawn');
    return session.current().page === page ? report.violations.length : undefined;
  } catch {
    return undefined;
  }
}

export function useOptionSolver(): OptionSolver {
  const worker = useRef<Worked | undefined>(undefined);
  const run = useRef(0);
  useEffect(() => () => worker.current?.worker.terminate(), []);

  const worked = useCallback((): Worked => {
    if (!worker.current) {
      const made = new Worker(new URL('../worker/solver.worker.ts', import.meta.url), { type: 'module' });
      const holder: { w?: Worked } = {};
      const session = new LayoutSession(workerChannel(made), (state) => {
        const idle = holder.w?.idle;
        if (state.pending > 0 || !idle || !holder.w) return;
        holder.w.idle = undefined;
        idle();
      });
      holder.w = { worker: made, session, idle: undefined };
      worker.current = holder.w;
    }
    return worker.current;
  }, []);

  const start = useCallback((pages: readonly LayoutPage[], { onSolved, onVerified }: OptionCallbacks): void => {
    const mine = ++run.current;
    const w = worked();
    void (async () => {
      const solved: boolean[] = [];
      for (const [i, page] of pages.entries()) {
        const one = await solveOne(w, page);
        if (run.current !== mine) return;
        solved[i] = one !== undefined;
        onSolved(i, one);
      }
      for (const [i, page] of pages.entries()) {
        if (!solved[i]) continue;
        const violations = await verifyOne(w.session, page);
        if (run.current !== mine) return;
        onVerified(i, violations);
      }
    })();
  }, [worked]);

  const stop = useCallback((): void => {
    run.current++;
  }, []);

  const warm = useCallback((page: LayoutPage): void => worked().session.sync(page), [worked]);

  return { run: start, warm, stop };
}
