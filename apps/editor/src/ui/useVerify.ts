/** The Verify button: runs the independent verifier on the worker's layout and shows the result for that page only. */
import type { LayoutPage } from '@layout-synth/layout';
import { useEffect, useRef, useState } from 'react';
import type { LiveLayout } from './useLayout';
import type { VerifyState } from './ToolsMenu';

export function useVerify(live: LiveLayout, page: LayoutPage): { verify: VerifyState; runVerify(): void } {
  const [verify, setVerify] = useState<VerifyState>({ status: 'idle' });
  const generation = useRef(0);
  useEffect(() => {
    generation.current += 1;
    setVerify({ status: 'idle' });
  }, [page]);

  const runVerify = (): void => {
    setVerify({ status: 'running' });
    const start = performance.now();
    const asked = generation.current;
    // A result for a page that has since changed would describe an older layout, so it is dropped.
    const settle = (next: VerifyState): void => {
      if (asked === generation.current) setVerify(next);
    };
    live.verify().then(
      (report) => settle({ status: 'done', report, ms: performance.now() - start }),
      (error: unknown) => settle({ status: 'failed', message: error instanceof Error ? error.message : String(error) }),
    );
  };
  return { verify, runVerify };
}
