/**
 * Moving a block by grabbing it (docs/editor/grid.md, "Moving blocks"). Pointer events, not HTML5 drag and drop:
 * a press only becomes a move once the pointer travels 4 px, so a click still selects and edits. While moving, an
 * outline of the block stays under the pointer at the point it was grabbed, and every pointer position is judged
 * (model/dropJudge.ts) so only a legal target is shown, and the page the drop there gives is drawn live (liveWatch.ts);
 * letting go on one commits that page as one undo step, anywhere else (or Escape) sends it back with a short animation.
 */
import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import type { DropSubject, DropTarget, DropVerdict, LegalTarget, SectionArea } from '../model/dropJudge';
import { SETTLE_MS, snapHintDue, snapHintSeen } from './DragCues';
import type { DragView, DropJudge } from './useCanvasDrop';

export const MOVE_THRESHOLD = 4;
const BACK_MS = 240;

export interface MoveView extends DragView {
  id: string;
  hint: boolean;
  /** How far the pointer has moved since the press (screen pixels): the lifted block follows it at its grab offset. */
  offset: { dx: number; dy: number };
  /** Every legal target, found when the move starts, and the sections whose grids are drawn. */
  targets: readonly LegalTarget[];
  sections: readonly SectionArea[];
}

/** Told where the move is, so the page at the target under the pointer is drawn live (liveWatch.ts). */
export interface MoveWatch {
  begin(): void;
  hover(id: string, key: string | undefined, target: DropTarget | undefined): void;
  /** The drop on a legal target: the target whose page is on screen, which is what is committed. */
  drop(): DropTarget | undefined;
  /** No drop: the page as it was. */
  end(): void;
}

/** What stays on screen for a moment after a move ends: the cues settling, or the block flying back. */
export type MoveAfter = { kind: 'settle'; view: MoveView } | { kind: 'back'; id: string; dx: number; dy: number; n: number };

interface Press {
  id: string;
  subject: DropSubject;
  x: number;
  y: number;
  active: boolean;
  verdict: DropVerdict | undefined;
  hint: boolean;
  targets: readonly LegalTarget[];
  sections: readonly SectionArea[];
}

export interface BlockMove {
  view: MoveView | undefined;
  after: MoveAfter | undefined;
  start(e: PointerEvent<HTMLElement>, id: string): void;
  /** Swallows the click that ends a move, so the block isn't also opened for typing. */
  onClickCapture(e: MouseEvent<HTMLElement>): void;
}

function setBodyState(moving: boolean, blocked: boolean): void {
  document.body.classList.toggle('moving-block', moving);
  document.body.classList.toggle('move-blocked', moving && blocked);
}

export function useBlockMove(judge: DropJudge, commit: (id: string, target: DropTarget) => void, watch?: MoveWatch): BlockMove {
  const press = useRef<Press | undefined>(undefined);
  const deps = useRef({ judge, commit, watch });
  deps.current = { judge, commit, watch };
  const [view, setView] = useState<MoveView | undefined>();
  const [after, setAfter] = useState<MoveAfter | undefined>();
  const suppress = useRef(0);
  const timer = useRef(0);
  const detach = useRef<() => void>(() => undefined);
  useEffect(() => () => {
    detach.current();
    window.clearTimeout(timer.current);
    setBodyState(false, false);
  }, []);

  const finish = useCallback((drop: boolean, clientX: number, clientY: number): void => {
    const p = press.current;
    press.current = undefined;
    detach.current();
    setBodyState(false, false);
    if (!p?.active) return;
    suppress.current = Date.now();
    if (p.hint) snapHintSeen();
    const current = viewOf(p, deps.current.judge, clientX, clientY);
    setView(undefined);
    window.clearTimeout(timer.current);
    const watch = deps.current.watch;
    if (drop && p.verdict?.kind === 'drop' && current) {
      deps.current.commit(p.id, watch?.drop() ?? p.verdict.target);
      setAfter({ kind: 'settle', view: current });
    } else {
      watch?.end();
      setAfter((a) => ({ kind: 'back', id: p.id, dx: clientX - p.x, dy: clientY - p.y, n: (a?.kind === 'back' ? a.n : 0) + 1 }));
    }
    timer.current = window.setTimeout(() => setAfter(undefined), drop && p.verdict?.kind === 'drop' ? SETTLE_MS : BACK_MS);
  }, []);

  const start = useCallback((e: PointerEvent<HTMLElement>, id: string): void => {
    const subject = deps.current.judge.subjectOf(id);
    if (e.button !== 0 || !subject || press.current) return;
    press.current = { id, subject, x: e.clientX, y: e.clientY, active: false, verdict: undefined, hint: false, targets: [], sections: [] };
    let last = { x: e.clientX, y: e.clientY };
    const move = (ev: globalThis.PointerEvent): void => {
      const p = press.current;
      if (!p) return;
      last = { x: ev.clientX, y: ev.clientY };
      if (!p.active && Math.hypot(ev.clientX - p.x, ev.clientY - p.y) < MOVE_THRESHOLD) return;
      if (!p.active) {
        p.active = true;
        p.hint = snapHintDue();
        p.targets = deps.current.judge.targets(p.subject);
        p.sections = deps.current.judge.sections();
        deps.current.watch?.begin();
        window.getSelection()?.removeAllRanges();
      }
      p.verdict = deps.current.judge.at(p.subject, ev.clientX, ev.clientY);
      const drop = p.verdict?.kind === 'drop' ? p.verdict : undefined;
      deps.current.watch?.hover(p.id, drop?.key, drop?.target);
      setBodyState(true, p.verdict?.kind !== 'drop');
      setView(viewOf(p, deps.current.judge, ev.clientX, ev.clientY));
    };
    const up = (ev: globalThis.PointerEvent): void => finish(true, ev.clientX, ev.clientY);
    const cancel = (): void => finish(false, last.x, last.y);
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

  const onClickCapture = useCallback((e: MouseEvent<HTMLElement>): void => {
    if (Date.now() - suppress.current > 400) return;
    suppress.current = 0;
    e.stopPropagation();
    e.preventDefault();
  }, []);

  return { view, after, start, onClickCapture };
}

function viewOf(p: Press, judge: DropJudge, clientX: number, clientY: number): MoveView | undefined {
  const offset = { dx: clientX - p.x, dy: clientY - p.y };
  const { targets, sections } = p;
  return p.verdict && { id: p.id, subject: p.subject, verdict: p.verdict, pointer: judge.local(clientX, clientY), hint: p.hint, offset, targets, sections };
}
