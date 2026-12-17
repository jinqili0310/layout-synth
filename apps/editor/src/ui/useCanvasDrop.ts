/**
 * Dropping on the canvas from outside it: a palette item is added, a block dragged from the page outline moves.
 * Both are judged like a move on the canvas (model/dropJudge.ts): only legal spots show a target; elsewhere the
 * pointer shows "not allowed" with the reason, and a drop there does nothing. While a palette item is dragged over
 * a legal spot the page with it added there is drawn live (liveWatch.ts), and the drop adds that very block; on an
 * empty page, anywhere on it shows the block as the page's first. A block dragged from the outline is drawn live on
 * the legal target under the pointer the same way (outlineDrag.ts), and the drop moves it there.
 */
import { useEffect, useRef, useState, type DragEvent } from 'react';
import type { DocBlock } from '../model/doc';
import { besideDrop, type DropSubject, type DropTarget, type DropVerdict, type LegalTarget, type SectionArea } from '../model/dropJudge';
import type { BesideDrop } from '../model/hints';
import type { Insertion } from '../model/insertion';
import { isAddKind, type AddKind } from '../model/labels';
import { ADD_DRAG_TYPE, ADD_HEADING_TYPE, draggedAddKind } from './AddTab';
import type { AddPreview, MovePreview } from './liveWatch';
import { outlineDragged, outlineDropped } from './outlineDrag';
import { newBlock } from './useEditing';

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
  add(kind: AddKind, slot: number, picture?: string, made?: DocBlock): void;
  moveBeside(id: string, drop: BesideDrop): void;
  addBeside(kind: AddKind, drop: BesideDrop, made?: DocBlock): void;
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

function commitAdd(actions: DropActions, kind: AddKind, target: DropTarget, made?: DocBlock): void {
  const beside = besideDrop(target);
  if (beside) actions.addBeside(kind, beside, made);
  else actions.add(kind, actions.slotOf(target), undefined, made);
}

interface Adding {
  kind: AddKind;
  block: DocBlock;
}

/** The palette block a drag shows live: made once, when the drag first comes over the page. */
function useLiveAdd(live: AddPreview | undefined) {
  const adding = useRef<Adding | undefined>(undefined);
  const ref = useRef(live);
  ref.current = live;
  useEffect(() => {
    // A drag cancelled with Escape, or dropped outside the canvas: the page as it was.
    const end = (): void => {
      if (adding.current) ref.current?.end();
      adding.current = undefined;
    };
    window.addEventListener('dragend', end);
    return () => window.removeEventListener('dragend', end);
  }, []);
  return {
    hover(target: DropTarget | undefined): void {
      const kind = draggedAddKind();
      const preview = ref.current;
      if (!kind || !preview) return;
      if (adding.current?.kind !== kind) {
        adding.current = { kind, block: newBlock(kind) };
        preview.begin();
      }
      preview.hover(adding.current.block, target);
    },
    away(): void {
      if (adding.current) ref.current?.hover(adding.current.block, undefined);
    },
    /** The drop: the block and target on screen, or the block alone when nothing was shown yet. */
    drop(): { block: DocBlock | undefined; target: DropTarget | undefined } {
      const made = adding.current;
      adding.current = undefined;
      if (!made) return { block: undefined, target: undefined };
      const shown = ref.current?.drop();
      return { block: made.block, target: shown?.target };
    },
  };
}

/** An outline block over the canvas: the page with it on the legal target under the pointer, or as it was. */
function hoverMove(move: MovePreview | undefined, verdict: DropVerdict | undefined): void {
  const id = outlineDragged();
  if (!move || id === undefined) return;
  if (verdict?.kind === 'drop') move.hover(id, verdict.key, verdict.target);
  else move.hover(id, undefined, undefined);
}

/** The drop of an outline block: the target shown live, else the one under the pointer. */
function dropMove(move: MovePreview | undefined, verdict: DropVerdict | undefined): DropTarget | undefined {
  const live = outlineDragged() !== undefined;
  outlineDropped();
  const shown = live ? move?.drop() : undefined;
  return shown ?? (verdict?.kind === 'drop' ? verdict.target : undefined);
}

/** Where a palette block goes on an empty page: first. */
const FIRST: DropTarget = { id: '', where: 'before' };

function sameView(a: DragView | undefined, b: DragView): boolean {
  if (!a || a.pointer.left !== b.pointer.left || a.pointer.top !== b.pointer.top) return false;
  return JSON.stringify(a.verdict) === JSON.stringify(b.verdict);
}

export function useCanvasDrop(actions: DropActions, judge: DropJudge, live?: AddPreview, move?: MovePreview): DropHandlers {
  const [view, setView] = useState<DragView | undefined>();
  const adding = useLiveAdd(live);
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
        adding.hover(FIRST);
        return;
      }
      e.dataTransfer.dropEffect = verdict?.kind !== 'drop' ? 'none' : kind === 'move' ? 'move' : 'copy';
      if (kind === 'add') adding.hover(verdict?.kind === 'drop' ? verdict.target : undefined);
      else hoverMove(move, verdict);
      const next = verdict && { subject, verdict, pointer: judge.local(e.clientX, e.clientY) };
      if (!next) setView(undefined);
      else if (!sameView(view, next)) setView(next);
    },
    onDragLeave(e) {
      if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
      setView(undefined);
      adding.away();
      hoverMove(move, undefined);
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
        const target = dropMove(move, verdict);
        if (target) commitMove(actions, id, target);
        return;
      }
      const added = e.dataTransfer.getData(ADD_DRAG_TYPE);
      const shown = adding.drop();
      if (!isAddKind(added)) return;
      if (judge.empty) return actions.add(added, shown.target ? actions.slotOf(shown.target) : 0, undefined, shown.block?.kind === newBlock(added).kind ? shown.block : undefined);
      const verdict = judge.at({ alone: added === 'h1' || added === 'h2' || added === 'h3' || added === 'menu' || added === 'footer' }, e.clientX, e.clientY);
      if (verdict?.kind !== 'drop') return;
      const made = shown.block?.kind === newBlock(added).kind ? shown.block : undefined;
      commitAdd(actions, added, shown.target ?? verdict.target, made);
    },
  };
}
