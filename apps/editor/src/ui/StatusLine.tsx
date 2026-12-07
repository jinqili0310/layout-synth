/** What the solver did last: rows at this width, page height, time of the last solve or edit, errors. */
import type { Placement } from '../model/geometry';
import type { SessionState } from '../worker/session';

export interface StatusLineProps {
  state: SessionState;
  placement: Placement | undefined;
  docBlocks: number;
  laidOut: number;
}

export function StatusLine({ state, placement, docBlocks, laidOut }: StatusLineProps) {
  const parts: string[] = [];
  if (placement) parts.push(`${placement.w} px · tier ${placement.frame.tier.columns} columns · ${placement.rows} rows · ${placement.height} px tall`);
  parts.push(`${laidOut} of ${docBlocks} blocks laid out`);
  if (state.lastOp) parts.push(`last ${state.lastOp.type} ${state.lastOp.ms.toFixed(1)} ms`);
  const busy = state.pending > 0 || (!state.layout && !state.error);
  return (
    <div className="status" data-testid="status" data-busy={busy ? '1' : '0'}>
      <span>{parts.join(' · ')}</span>
      {busy && <span className="busy">{state.layout ? 'updating…' : 'solving…'}</span>}
      {state.error && <span className="problem" role="alert">{`Solver: ${state.error}`}</span>}
    </div>
  );
}
