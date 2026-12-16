/**
 * Dragging a gap chip (docs/editor/spacing.md): a press on a gap becomes a drag after 4 px, like moving a block.
 * The pointer's travel along the gap's axis (in page pixels) asks for a size; the nearest step of the role on the
 * spacing scale is offered, so the ghost jumps from step to step. A step the spacing rules refuse shows its reason
 * and no ghost, and letting go there (or Escape) changes nothing; letting go on an allowed step sets the role's
 * step as one undo step. A press that never moves selects the gap.
 */
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import type { Heuristic } from '@layout-synth/layout';
import type { GapRect } from '../model/gaps';
import { pinnedReason, stepOptions, tierOf, type StepOption, type Steps } from '../model/spacing';
import { MOVE_THRESHOLD } from './useBlockMove';

export interface GapDragView {
  gap: GapRect;
  /** The step under the pointer, with its value at this width and why it is refused (if it is). */
  option: StepOption;
  steps: Steps;
  /** Stage-local screen point of the pointer. */
  pointer: { left: number; top: number };
}

export interface GapDragDeps {
  heuristic: Heuristic;
  steps: Steps;
  width: number;
  scale: number;
  local(clientX: number, clientY: number): { left: number; top: number };
  select(gap: GapRect): void;
  commit(steps: Steps): void;
  /** Told the steps under the pointer (undefined: none allowed), so the reflow can be previewed. */
  hover?(steps: Steps | undefined): void;
  begin?(): void;
  /** The drop: the steps whose page is on screen, which is what is committed. */
  drop?(): Steps | undefined;
  /** No drop: the page as it was. */
  end?(): void;
}

export interface GapDrag {
  view: GapDragView | undefined;
  /** The drag that just ended, for a moment: settled on its step, or refused. */
  after: { view: GapDragView; dropped: boolean } | undefined;
  start(e: PointerEvent<HTMLElement>, gap: GapRect): void;
}

interface Press {
  gap: GapRect;
  x: number;
  y: number;
  active: boolean;
  options: StepOption[];
  current: StepOption | undefined;
  pinned: string | undefined;
  view: GapDragView | undefined;
}

const AFTER_MS = 260;

/** The option nearest to `wanted` px (on a tie, the one nearer the current step). */
export function nearestOption(options: readonly StepOption[], wanted: number): StepOption | undefined {
  let best: StepOption | undefined;
  for (const o of options) {
    if (!best || Math.abs(o.value - wanted) < Math.abs(best.value - wanted) || (Math.abs(o.value - wanted) === Math.abs(best.value - wanted) && Math.abs(o.step) < Math.abs(best.step))) best = o;
  }
  return best;
}

function travel(p: Press, clientX: number, clientY: number, scale: number): number {
  const d = p.gap.axis === 'x' ? clientX - p.x : clientY - p.y;
  return (d / scale) * p.gap.grow;
}

function optionAt(p: Press, deps: GapDragDeps, clientX: number, clientY: number): StepOption | undefined {
  const current = p.current;
  if (!current) return undefined;
  if (p.pinned) return { ...current, reason: p.pinned };
  return nearestOption(p.options, current.value + travel(p, clientX, clientY, deps.scale));
}

export function useGapDrag(deps: GapDragDeps): GapDrag {
  const ref = useRef(deps);
  ref.current = deps;
  const press = useRef<Press | undefined>(undefined);
  const [view, setView] = useState<GapDragView | undefined>();
  const [after, setAfter] = useState<GapDrag['after']>();
  const detach = useRef<() => void>(() => undefined);
  const timer = useRef(0);
  useEffect(() => () => {
    detach.current();
    window.clearTimeout(timer.current);
    document.body.classList.remove('dragging-gap', 'move-blocked', 'gap-axis-x', 'gap-axis-y');
  }, []);

  const finish = useCallback((drop: boolean): void => {
    const p = press.current;
    press.current = undefined;
    detach.current();
    document.body.classList.remove('dragging-gap', 'move-blocked', 'gap-axis-x', 'gap-axis-y');
    const d = ref.current;
    if (!p) return;
    if (!p.active) {
      if (drop) d.select(p.gap);
      return;
    }
    setView(undefined);
    const last = p.view;
    const ok = drop && last !== undefined && last.option.reason === undefined && last.option.step !== d.steps[p.gap.role];
    if (ok && last) d.commit(d.drop?.() ?? last.steps);
    else d.end?.();
    if (last) setAfter({ view: last, dropped: ok });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAfter(undefined), AFTER_MS);
  }, []);

  const start = useCallback((e: PointerEvent<HTMLElement>, gap: GapRect): void => {
    if (e.button !== 0 || press.current) return;
    e.stopPropagation();
    e.preventDefault();
    // preventDefault keeps the focus where it was; a gap is grabbed like the canvas is clicked, so let go of a field.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    press.current = { gap, x: e.clientX, y: e.clientY, active: false, options: [], current: undefined, pinned: undefined, view: undefined };
    const move = (ev: globalThis.PointerEvent): void => {
      const p = press.current;
      const d = ref.current;
      if (!p) return;
      if (!p.active && Math.hypot(ev.clientX - p.x, ev.clientY - p.y) < MOVE_THRESHOLD) return;
      if (!p.active) begin(p, d);
      const option = optionAt(p, d, ev.clientX, ev.clientY);
      if (!option) return;
      const steps = { ...d.steps, [p.gap.role]: option.step };
      p.view = { gap: p.gap, option, steps, pointer: d.local(ev.clientX, ev.clientY) };
      document.body.classList.toggle('move-blocked', option.reason !== undefined);
      d.hover?.(option.reason === undefined && option.step !== d.steps[p.gap.role] ? steps : undefined);
      setView(p.view);
    };
    const up = (): void => finish(true);
    const cancel = (): void => finish(false);
    const key = (ev: KeyboardEvent): void => {
      if (ev.key !== 'Escape' || !press.current?.active) return;
      ev.stopPropagation();
      ev.preventDefault();
      cancel();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', key, true);
    detach.current = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', key, true);
      detach.current = () => undefined;
    };
  }, [finish]);

  return { view, after, start };
}

function begin(p: Press, d: GapDragDeps): void {
  p.active = true;
  d.begin?.();
  p.options = stepOptions(d.heuristic, d.steps, p.gap.role, d.width);
  p.current = p.options.find((o) => o.step === d.steps[p.gap.role]);
  const tier = tierOf(d.heuristic, d.steps, d.width);
  p.pinned = tier && pinnedReason(tier, p.gap.role);
  document.body.classList.add('dragging-gap', `gap-axis-${p.gap.axis}`);
  window.getSelection()?.removeAllRanges();
}
