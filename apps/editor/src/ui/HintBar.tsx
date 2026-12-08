/** The line under the canvas: how to edit, and what the solver did last. */
import type { Placement } from '../model/geometry';
import type { SessionState } from '../worker/session';

export interface HintBarProps {
  state: SessionState;
  placement: Placement | undefined;
  docBlocks: number;
  laidOut: number;
}

export function HintBar({ state, placement, docBlocks, laidOut }: HintBarProps) {
  const parts: string[] = [];
  if (placement) parts.push(`${placement.frame.tier.columns} columns · ${placement.rows} rows · ${placement.height} px tall`);
  parts.push(`${laidOut} of ${docBlocks} blocks laid out`);
  if (state.lastOp) parts.push(`last ${state.lastOp.type} ${state.lastOp.ms.toFixed(1)} ms`);
  const busy = state.pending > 0 || (!state.layout && !state.error);
  return (
    <footer className="hintbar">
      <span className="hint-keys">
        Type to edit. <kbd>/</kbd> adds a block here. <kbd>+</kbd> on an edge adds beside, above or below. Drag the blue tab to move it, or its side to resize it.
      </span>
      <span className="grow" />
      {state.error && <span className="problem" role="alert">{`Solver: ${state.error}`}</span>}
      <span className="status" data-testid="status" data-busy={busy ? '1' : '0'}>
        {busy && <span className="busy">{state.layout ? 'Updating… ' : 'Solving… '}</span>}
        {parts.join(' · ')}
      </span>
    </footer>
  );
}
