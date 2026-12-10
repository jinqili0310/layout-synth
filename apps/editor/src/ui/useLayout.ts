/** The layout of the current page, kept by the solver worker; page changes are sent after a short pause. */
import type { LayoutPage } from '@layout-synth/layout';
import type { Report } from '@layout-synth/layout-verify';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LayoutSession, workerChannel, type SessionState } from '../worker/session';

const SYNC_DELAY_MS = 60;
const EMPTY: SessionState = { layout: undefined, page: undefined, pending: 0, lastOp: undefined, error: undefined };

export interface LiveLayout {
  state: SessionState;
  /** Counts the pages given to the hook: each new page gets the next number. */
  seq: number;
  /** Until page `seq` has been sent to the worker and every request is answered (or the solver failed). */
  busy: boolean;
  /** Verifies the current page, sending it to the worker first if it is still waiting for the pause to end. */
  verify(): Promise<Report>;
}

/** The number of the current page, one more for each new page object. */
function usePageSeq(page: LayoutPage): number {
  const [tracked, setTracked] = useState({ page, seq: 1 });
  if (tracked.page === page) return tracked.seq;
  const next = { page, seq: tracked.seq + 1 };
  setTracked(next);
  return next.seq;
}

export function useLayout(page: LayoutPage): LiveLayout {
  const [state, setState] = useState<SessionState>(EMPTY);
  const seq = usePageSeq(page);
  const [synced, setSynced] = useState(0);
  const session = useRef<LayoutSession | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef({ page, seq });
  latest.current = { page, seq };

  const flush = useCallback((): LayoutSession | undefined => {
    clearTimeout(timer.current);
    const current = session.current;
    current?.sync(latest.current.page);
    if (current) setSynced(latest.current.seq);
    return current;
  }, []);

  useEffect(() => {
    const worker = new Worker(new URL('../worker/solver.worker.ts', import.meta.url), { type: 'module' });
    const created = new LayoutSession(workerChannel(worker), setState);
    session.current = created;
    flush();
    return () => {
      worker.terminate();
      if (session.current === created) session.current = undefined;
    };
  }, [flush]);

  useEffect(() => {
    timer.current = setTimeout(flush, SYNC_DELAY_MS);
    return () => clearTimeout(timer.current);
  }, [page, flush]);

  const verify = useCallback((): Promise<Report> => {
    const current = flush();
    return current ? current.verify(latest.current.page) : Promise.reject(new Error('the solver is not running'));
  }, [flush]);

  const busy = state.pending > 0 || synced !== seq || (!state.layout && !state.error);
  return { state, seq, busy, verify };
}
