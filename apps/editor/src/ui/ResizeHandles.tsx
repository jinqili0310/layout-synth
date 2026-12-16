/**
 * Resize handles on the selected block: its right edge and the two dots at its bottom corners. While dragging,
 * the row's grid appears (DragCues.tsx) and a ghost outline jumps between the column edges and ratio guides of
 * the block's lane (docs/editor/grid.md); a label by the pointer names the snap. Letting go sets the block's span
 * hint (SPEC 2.6) for that many columns and the solver decides the actual width, so a block can't land off the
 * grid. While dragging, the page at the snapped span is drawn live (liveWatch.ts), its row re-solved at each snap;
 * letting go commits that page. Escape cancels.
 */
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { LaneName, WidthFrame } from '@layout-synth/layout';
import type { PlacedBox } from '../model/geometry';
import { nearestTarget, resizeTargets, type SnapTarget } from '../model/grid';
import { DragCues, SETTLE_MS, snapHintDue, snapHintSeen } from './DragCues';
import type { ResizePreview } from './liveWatch';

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
  /** Draws the page at the snapped span live while dragging. */
  live?: ResizePreview;
}

type Side = 'left' | 'right';

interface Drag {
  side: Side;
  clientX: number;
  /** The box when the drag started: the live page moves the block itself, the snap stays relative to this. */
  box: PlacedBox;
  /** The chrome, whose screen position places the label by the pointer (it follows the live box). */
  chrome: Element | null;
  live: boolean;
  row: ResizeSpec['row'];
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
  box: PlacedBox;
  row: ResizeSpec['row'];
}

const NO_HINTS = 'Widths apply from 8 columns; widen the page';

function snap(spec: ResizeSpec, drag: Drag, clientX: number): SnapTarget | undefined {
  const { box } = drag;
  const edge = drag.side === 'right' ? box.x + box.width : box.x;
  return nearestTarget(drag.targets, edge + (clientX - drag.clientX) / spec.scale);
}

function CueView({ spec, cue }: { spec: ResizeSpec; cue: Cue }) {
  const { frame, scale } = spec;
  const { target, box } = cue;
  const ghost = target && (cue.side === 'right' ? { x0: box.x, x1: target.x } : { x0: target.x, x1: box.x + box.width });
  return (
    <DragCues
      frame={frame} scale={scale} origin={{ x: spec.box.x, y: spec.box.y }} settling={cue.settling}
      row={target ? { ...cue.row, lane: spec.lane } : undefined}
      marks={cue.targets} snap={target}
      ghost={ghost && { ...ghost, y: box.y, height: box.height }}
      label={{ ...cue.pointer, text: target ? target.label : NO_HINTS, blocked: !target, hint: cue.hint }}
    />
  );
}

function cueOf(d: Drag, clientX: number, clientY: number): Cue {
  const origin = d.chrome?.getBoundingClientRect();
  const pointer = { left: clientX - (origin?.left ?? 0), top: clientY - (origin?.top ?? 0) };
  return { side: d.side, targets: d.targets, target: d.target, pointer, hint: d.hint, settling: false, box: d.box, row: d.row };
}

function startDrag(spec: ResizeSpec, side: Side, e: PointerEvent<HTMLElement>): Drag {
  e.stopPropagation();
  e.preventDefault();
  e.currentTarget.setPointerCapture?.(e.pointerId);
  const targets = resizeTargets(spec.frame, spec.lane, spec.box, side, spec.heuristicKey);
  const d: Drag = { side, clientX: e.clientX, box: spec.box, row: spec.row, chrome: e.currentTarget.parentElement, live: false, targets, target: undefined, hint: snapHintDue() };
  d.target = snap(spec, d, e.clientX);
  return d;
}

/** Escape while `on`: `onEscape` says whether it took the key. */
function useEscape(on: boolean, onEscape: () => boolean): void {
  const ref = useRef(onEscape);
  ref.current = onEscape;
  useEffect(() => {
    if (!on) return undefined;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && ref.current()) e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [on]);
}

/** Past 2 px the page at the snapped span is drawn live; the first time, the live preview starts. */
function hoverLive(live: ResizePreview | undefined, d: Drag, clientX: number): void {
  if (!live || Math.abs(clientX - d.clientX) < 2) return;
  if (!d.live) live.begin();
  d.live = true;
  live.hover(d.target?.twelfths);
}

function useResizeDrag(spec: ResizeSpec) {
  const drag = useRef<Drag | undefined>(undefined);
  const [cue, setCue] = useState<Cue | undefined>();
  const timer = useRef(0);
  const current = useRef(spec);
  current.current = spec;
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const show = (d: Drag, clientX: number, clientY: number): void => setCue(cueOf(d, clientX, clientY));
  const end = (settle: boolean): void => {
    const d = drag.current;
    if (d?.hint) snapHintSeen();
    drag.current = undefined;
    if (d?.live && !settle) current.current.live?.end();
    window.clearTimeout(timer.current);
    if (!settle) return setCue(undefined);
    setCue((c) => c && { ...c, settling: true });
    timer.current = window.setTimeout(() => setCue(undefined), SETTLE_MS);
  };
  useEscape(cue !== undefined && !cue.settling, () => {
    if (!drag.current) return false;
    end(false);
    return true;
  });
  const down = (side: Side) => (e: PointerEvent<HTMLElement>): void => {
    const d = startDrag(spec, side, e);
    drag.current = d;
    show(d, e.clientX, e.clientY);
  };
  const move = (e: PointerEvent<HTMLElement>): void => {
    const d = drag.current;
    if (!d) return;
    d.target = snap(spec, d, e.clientX);
    hoverLive(current.current.live, d, e.clientX);
    show(d, e.clientX, e.clientY);
  };
  const up = (e: PointerEvent<HTMLElement>): void => {
    const d = drag.current;
    if (!d) return;
    const moved = d.target !== undefined && Math.abs(e.clientX - d.clientX) >= 2;
    end(moved);
    if (!moved || !d.target) return;
    const shown = d.live ? current.current.live?.drop() : undefined;
    spec.onResize(shown ?? d.target.twelfths);
  };
  const cancel = (): void => {
    if (drag.current) end(false);
  };
  return { cue, down, move, up, cancel };
}

export function ResizeHandles({ spec }: { spec: ResizeSpec }) {
  const { cue, down, move, up, cancel } = useResizeDrag(spec);
  const handle = (side: Side, cls: string, testId: string) => (
    <span
      className={cls} data-testid={testId} role="separator" aria-orientation="vertical" aria-label="Drag to resize" title="Drag to resize; snaps to columns and guides"
      onMouseDown={(e) => e.stopPropagation()} onPointerDown={down(side)} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}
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
