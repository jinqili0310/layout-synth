/**
 * Resize handles on the selected block: its right edge and the two dots at its bottom corners. While dragging,
 * the row's grid appears (DragCues.tsx) and a ghost outline jumps between the column edges and ratio guides of
 * the block's lane (docs/editor/grid.md); a label by the pointer names the snap. Letting go sets the block's span
 * hint (SPEC 2.6) for that many columns and the solver decides the actual width, so a block can't land off the
 * grid. Escape cancels.
 */
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { LaneName, WidthFrame } from '@layout-synth/layout';
import type { PlacedBox } from '../model/geometry';
import { nearestTarget, resizeTargets, type SnapTarget } from '../model/grid';
import { DragCues, SETTLE_MS, snapHintDue, snapHintSeen } from './DragCues';

export interface ResizeSpec {
  box: PlacedBox;
  frame: WidthFrame;
  lane: LaneName;
  /** The row the box is in (content pixels), for the row grid. */
  row: { y: number; height: number };
  heuristicKey: string;
  /** Screen pixels per page pixel. */
  scale: number;
  onResize(twelfths: number): void;
}

type Side = 'left' | 'right';

interface Drag {
  side: Side;
  clientX: number;
  /** The chrome's screen position, to place the label by the pointer. */
  originX: number;
  originY: number;
  targets: SnapTarget[];
  target: SnapTarget | undefined;
  hint: boolean;
}

interface Cue {
  side: Side;
  targets: SnapTarget[];
  target: SnapTarget | undefined;
  pointer: { left: number; top: number };
  hint: boolean;
  settling: boolean;
}

const NO_HINTS = 'Widths apply from 8 columns; widen the page';

function snap(spec: ResizeSpec, drag: Drag, clientX: number): SnapTarget | undefined {
  const { box } = spec;
  const edge = drag.side === 'right' ? box.x + box.width : box.x;
  return nearestTarget(drag.targets, edge + (clientX - drag.clientX) / spec.scale);
}

function CueView({ spec, cue }: { spec: ResizeSpec; cue: Cue }) {
  const { box, frame, scale } = spec;
  const { target } = cue;
  const ghost = target && (cue.side === 'right' ? { x0: box.x, x1: target.x } : { x0: target.x, x1: box.x + box.width });
  return (
    <DragCues
      frame={frame} scale={scale} origin={{ x: box.x, y: box.y }} settling={cue.settling}
      row={target ? { ...spec.row, lane: spec.lane } : undefined}
      marks={cue.targets} snap={target}
      ghost={ghost && { ...ghost, y: box.y, height: box.height }}
      label={{ ...cue.pointer, text: target ? target.label : NO_HINTS, blocked: !target, hint: cue.hint }}
    />
  );
}

function useResizeDrag(spec: ResizeSpec) {
  const drag = useRef<Drag | undefined>(undefined);
  const [cue, setCue] = useState<Cue | undefined>();
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const show = (d: Drag, clientX: number, clientY: number): void => {
    setCue({ side: d.side, targets: d.targets, target: d.target, pointer: { left: clientX - d.originX, top: clientY - d.originY }, hint: d.hint, settling: false });
  };
  const end = (settle: boolean): void => {
    if (drag.current?.hint) snapHintSeen();
    drag.current = undefined;
    window.clearTimeout(timer.current);
    if (!settle) return setCue(undefined);
    setCue((c) => c && { ...c, settling: true });
    timer.current = window.setTimeout(() => setCue(undefined), SETTLE_MS);
  };
  useEffect(() => {
    if (!cue || cue.settling) return undefined;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || !drag.current) return;
      e.stopPropagation();
      end(false);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [cue]);
  const down = (side: Side) => (e: PointerEvent<HTMLElement>): void => {
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const rect = e.currentTarget.parentElement?.getBoundingClientRect();
    const targets = resizeTargets(spec.frame, spec.lane, spec.box, side, spec.heuristicKey);
    const d: Drag = { side, clientX: e.clientX, originX: rect?.left ?? 0, originY: rect?.top ?? 0, targets, target: undefined, hint: snapHintDue() };
    d.target = snap(spec, d, e.clientX);
    drag.current = d;
    show(d, e.clientX, e.clientY);
  };
  const move = (e: PointerEvent<HTMLElement>): void => {
    const d = drag.current;
    if (!d) return;
    d.target = snap(spec, d, e.clientX);
    show(d, e.clientX, e.clientY);
  };
  const up = (e: PointerEvent<HTMLElement>): void => {
    const d = drag.current;
    if (!d) return;
    const moved = d.target !== undefined && Math.abs(e.clientX - d.clientX) >= 2;
    end(moved);
    if (moved && d.target) spec.onResize(d.target.twelfths);
  };
  return { cue, down, move, up };
}

export function ResizeHandles({ spec }: { spec: ResizeSpec }) {
  const { cue, down, move, up } = useResizeDrag(spec);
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
      {cue && <CueView spec={spec} cue={cue} />}
    </>
  );
}
