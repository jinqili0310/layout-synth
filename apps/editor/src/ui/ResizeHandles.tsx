/**
 * Resize handles on the selected block: its right edge and the two dots at its bottom corners. Dragging snaps to
 * the nearest column edge or ratio guide of the block's lane (docs/editor/grid.md) and shows it as a line with a
 * label; letting go sets the block's span hint (SPEC 2.6) for that many columns, and the solver decides the
 * actual width, so a block can't land off the grid.
 */
import { useRef, useState, type PointerEvent } from 'react';
import type { LaneName, WidthFrame } from '@layout-synth/layout';
import type { PlacedBox } from '../model/geometry';
import { nearestTarget, resizeTargets, type SnapTarget } from '../model/grid';

export interface ResizeSpec {
  box: PlacedBox;
  frame: WidthFrame;
  lane: LaneName;
  heuristicKey: string;
  /** Screen pixels per page pixel. */
  scale: number;
  onResize(twelfths: number): void;
}

type Side = 'left' | 'right';

interface Drag {
  side: Side;
  clientX: number;
  targets: SnapTarget[];
  target: SnapTarget | undefined;
}

interface Ghost {
  side: Side;
  target: SnapTarget | undefined;
}

function snap(spec: ResizeSpec, drag: Drag, clientX: number): SnapTarget | undefined {
  const { box } = spec;
  const edge = drag.side === 'right' ? box.x + box.width : box.x;
  return nearestTarget(drag.targets, edge + (clientX - drag.clientX) / spec.scale);
}

function GhostView({ spec, ghost }: { spec: ResizeSpec; ghost: Ghost }) {
  const { box, scale } = spec;
  const { target } = ghost;
  if (!target) {
    return <div className="resize-ghost" data-testid="resize-ghost" style={{ left: 0, right: 0 }}><span>Widths apply on wider screens</span></div>;
  }
  const at = (target.x - box.x) * scale;
  const style = ghost.side === 'right' ? { left: 0, width: at } : { left: at, width: box.width * scale - at };
  return (
    <div className="resize-ghost" data-testid="resize-ghost" data-snap-x={target.x} data-snap-kind={target.kind} data-twelfths={target.twelfths} style={style}>
      <i className={target.kind === 'guide' ? 'snap-line guide' : 'snap-line'} data-testid="snap-line" style={ghost.side === 'right' ? { right: -1 } : { left: -1 }} />
      <span>{target.label}</span>
    </div>
  );
}

export function ResizeHandles({ spec }: { spec: ResizeSpec }) {
  const drag = useRef<Drag | undefined>(undefined);
  const [ghost, setGhost] = useState<Ghost | undefined>();
  const down = (side: Side) => (e: PointerEvent<HTMLElement>): void => {
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const targets = resizeTargets(spec.frame, spec.lane, spec.box, side, spec.heuristicKey);
    const d: Drag = { side, clientX: e.clientX, targets, target: undefined };
    d.target = snap(spec, d, e.clientX);
    drag.current = d;
    setGhost({ side, target: d.target });
  };
  const move = (e: PointerEvent<HTMLElement>): void => {
    const d = drag.current;
    if (!d) return;
    d.target = snap(spec, d, e.clientX);
    setGhost({ side: d.side, target: d.target });
  };
  const up = (e: PointerEvent<HTMLElement>): void => {
    const d = drag.current;
    drag.current = undefined;
    setGhost(undefined);
    if (d && d.target && Math.abs(e.clientX - d.clientX) >= 2) spec.onResize(d.target.twelfths);
  };
  const handle = (side: Side, cls: string, testId: string) => (
    <span
      className={cls} data-testid={testId} role="separator" aria-orientation="vertical" aria-label="Drag to resize" title="Drag to resize; snaps to columns and guides"
      onMouseDown={(e) => e.stopPropagation()} onPointerDown={down(side)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
    />
  );
  return (
    <>
      {handle('right', 'resize-edge', 'resize-right')}
      {handle('left', 'resize-dot resize-dot-left', 'resize-left')}
      {handle('right', 'resize-dot resize-dot-right', 'resize-corner')}
      {ghost && <GhostView spec={spec} ghost={ghost} />}
    </>
  );
}
