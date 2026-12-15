/**
 * Dropping on the canvas from outside it: a palette item is added, a block dragged from the page outline moves.
 * Both are judged like a move on the canvas (model/dropJudge.ts): only legal spots show a target; elsewhere the
 * pointer shows "not allowed" with the reason, and a drop there does nothing.
 */
import { useEffect, useState, type DragEvent } from 'react';
import { besideDrop, type DropSubject, type DropTarget, type DropVerdict, type LegalTarget, type SectionArea } from '../model/dropJudge';
import type { BesideDrop } from '../model/hints';
import type { Insertion } from '../model/insertion';
import { isAddKind, type AddKind } from '../model/labels';
import { ADD_DRAG_TYPE, ADD_HEADING_TYPE } from './AddTab';

/** A block dragged by HTML5 drag and drop (the page outline). */
export const BLOCK_DRAG_TYPE = 'application/x-layout-block';

/** What a drag over the canvas currently shows: the verdict and the pointer, relative to the canvas stage. */
export interface DragView {
  subject: DropSubject;
  verdict: DropVerdict;
  pointer: { left: number; top: number };
}

export interface DropHandlers {
  view: DragView | undefined;
  onDragOver(e: DragEvent<HTMLElement>): void;
  onDragLeave(e: DragEvent<HTMLElement>): void;
  onDrop(e: DragEvent<HTMLElement>): void;
}

export interface DropActions {
  slotOf(target: Insertion): number;
  move(id: string, slot: number, ownRow?: boolean): void;
  add(kind: AddKind, slot: number): void;
  moveBeside(id: string, drop: BesideDrop): void;
  addBeside(kind: AddKind, drop: BesideDrop): void;
}

export interface DropJudge {
  /** The verdict at a client point; undefined before the page is laid out. */
  at(subject: DropSubject, clientX: number, clientY: number): DropVerdict | undefined;
  /** The client point relative to the canvas stage. */
  local(clientX: number, clientY: number): { left: number; top: number };
  subjectOf(id: string): DropSubject | undefined;
  /** The page has no blocks yet: a palette item dropped anywhere on it becomes the first. */
  empty: boolean;
  /** Every legal target for the subject, from the same rules as `at` (model/dropJudge.ts). */
  targets(subject: DropSubject): LegalTarget[];
  sections(): SectionArea[];
}

function dragKind(e: DragEvent): 'move' | 'add' | undefined {
  const types = Array.from(e.dataTransfer.types);
  if (types.includes(BLOCK_DRAG_TYPE)) return 'move';
  return types.includes(ADD_DRAG_TYPE) ? 'add' : undefined;
}

/** Commits a drop on a legal target: beside a block, or above or below it in a row of its own. */
export function commitMove(actions: DropActions, id: string, target: DropTarget): void {
  const beside = besideDrop(target);
  if (beside) actions.moveBeside(id, beside);
  else actions.move(id, actions.slotOf(target), true);
}

function commitAdd(actions: DropActions, kind: AddKind, target: DropTarget): void {
  const beside = besideDrop(target);
  if (beside) actions.addBeside(kind, beside);
  else actions.add(kind, actions.slotOf(target));
}

function sameView(a: DragView | undefined, b: DragView): boolean {
  if (!a || a.pointer.left !== b.pointer.left || a.pointer.top !== b.pointer.top) return false;
  return JSON.stringify(a.verdict) === JSON.stringify(b.verdict);
}

export function useCanvasDrop(actions: DropActions, judge: DropJudge): DropHandlers {
  const [view, setView] = useState<DragView | undefined>();
  useEffect(() => {
    // A drag cancelled with Escape, or dropped outside the canvas, never reaches onDrop.
    const clear = (): void => setView(undefined);
    window.addEventListener('dragend', clear);
    return () => window.removeEventListener('dragend', clear);
  }, []);
  return {
    view,
    onDragOver(e) {
      const kind = dragKind(e);
      if (!kind) return;
      e.preventDefault();
      const subject: DropSubject = { alone: kind === 'add' && e.dataTransfer.types.includes(ADD_HEADING_TYPE) };
      const verdict = judge.at(subject, e.clientX, e.clientY);
      if (judge.empty && kind === 'add') {
        e.dataTransfer.dropEffect = 'copy';
        return;
      }
      e.dataTransfer.dropEffect = verdict?.kind !== 'drop' ? 'none' : kind === 'move' ? 'move' : 'copy';
      const next = verdict && { subject, verdict, pointer: judge.local(e.clientX, e.clientY) };
      if (!next) setView(undefined);
      else if (!sameView(view, next)) setView(next);
    },
    onDragLeave(e) {
      if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setView(undefined);
    },
    onDrop(e) {
      const kind = dragKind(e);
      setView(undefined);
      if (!kind) return;
      e.preventDefault();
      if (kind === 'move') {
        const id = e.dataTransfer.getData(BLOCK_DRAG_TYPE);
        const subject = judge.subjectOf(id);
        const verdict = subject && judge.at(subject, e.clientX, e.clientY);
        if (verdict?.kind === 'drop') commitMove(actions, id, verdict.target);
        return;
      }
      const added = e.dataTransfer.getData(ADD_DRAG_TYPE);
      if (!isAddKind(added)) return;
      if (judge.empty) return actions.add(added, 0);
      const verdict = judge.at({ alone: added === 'h1' || added === 'h2' || added === 'h3' || added === 'menu' || added === 'footer' }, e.clientX, e.clientY);
      if (verdict?.kind === 'drop') commitAdd(actions, added, verdict.target);
    },
  };
}
