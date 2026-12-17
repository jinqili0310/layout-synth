/** The line under the canvas: how to edit, and what the solver did last. */
import type { Placement } from '../model/geometry';
import type { LiveLayout } from './useLayout';

export interface HintBarProps {
  live: LiveLayout;
  placement: Placement | undefined;
  docBlocks: number;
  laidOut: number;
}

/** `data-busy` is 0 once the layout drawn is that of page number `data-seq`, the current one (see useLayout). */
export function HintBar({ live, placement, docBlocks, laidOut }: HintBarProps) {
  const { state, busy } = live;
  const parts: string[] = [];
  if (placement) parts.push(`${placement.frame.tier.columns} columns · ${placement.rows} rows · ${placement.height} px tall`);
  parts.push(`${laidOut} of ${docBlocks} blocks laid out`);
  if (state.lastOp) parts.push(`last ${state.lastOp.type} ${state.lastOp.ms.toFixed(1)} ms`);
  return (
    <footer className="hintbar">
      <span className="hint-keys">
        Click to select, again (or double-click) to type. <kbd>/</kbd> adds a block here. <kbd>+</kbd> on an edge adds beside, above or below. Drag a block to move it, its side to resize it; it snaps to the grid.
      </span>
      <span className="grow" />
      {state.error && <span className="problem" role="alert">{`Solver: ${state.error}`}</span>}
      <span className="status" data-testid="status" data-busy={busy ? '1' : '0'} data-seq={live.seq}>
        {busy && <span className="busy">{state.layout ? 'Updating… ' : 'Solving… '}</span>}
        {parts.join(' · ')}
      </span>
    </footer>
  );
}
