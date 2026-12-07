/** The layout of the current page, kept by the solver worker; page changes are sent after a short pause. */
import type { LayoutPage } from '@layout-synth/layout';
import type { Report } from '@layout-synth/layout-verify';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LayoutSession, workerChannel, type SessionState } from '../worker/session';

const SYNC_DELAY_MS = 60;
const EMPTY: SessionState = { layout: undefined, page: undefined, pending: 0, lastOp: undefined, error: undefined };

export interface LiveLayout {
  state: SessionState;
  verify(): Promise<Report>;
}

export function useLayout(page: LayoutPage): LiveLayout {
  const [state, setState] = useState<SessionState>(EMPTY);
  const session = useRef<LayoutSession | undefined>(undefined);
  const latest = useRef(page);
  latest.current = page;

  useEffect(() => {
    const worker = new Worker(new URL('../worker/solver.worker.ts', import.meta.url), { type: 'module' });
    const created = new LayoutSession(workerChannel(worker), setState);
    session.current = created;
    created.sync(latest.current);
    return () => {
      worker.terminate();
      if (session.current === created) session.current = undefined;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => session.current?.sync(page), SYNC_DELAY_MS);
    return () => clearTimeout(timer);
  }, [page]);

  const verify = useCallback((): Promise<Report> => {
    const current = session.current;
    return current ? current.verify() : Promise.reject(new Error('the solver is not running'));
  }, []);

  return { state, verify };
}
