/**
 * Dropping on the canvas: a block dragged by its tab (or from the outline) moves, a palette item is added. The
 * drop goes before or after the box under the pointer, whichever half it is in; on the left or right quarter of
 * a box (from 8 columns) it goes beside that box, split at the snapped column edge or ratio guide.
 */
import { useState, type DragEvent } from 'react';
import type { PlacedBox } from '../model/geometry';
import type { SplitTarget } from '../model/grid';
import type { BesideDrop } from '../model/hints';
import type { Insertion } from '../model/insertion';
import { isAddKind, type AddKind } from '../model/labels';
import { ADD_DRAG_TYPE } from './AddTab';
import { BLOCK_DRAG_TYPE } from './SelectionChrome';

/** A drop point; a beside drop also carries its side and the split it snapped to. */
export interface DropTarget extends Insertion {
  side?: BesideDrop['side'];
  split?: SplitTarget;
}

/** The split a beside drop on `box` at page x snaps to, or undefined where no beside drop is allowed. */
export type SplitAt = (box: PlacedBox, x: number) => SplitTarget | undefined;

export interface DropHandlers {
  target: DropTarget | undefined;
  onDragOver(e: DragEvent<HTMLElement>): void;
  onDragLeave(e: DragEvent<HTMLElement>): void;
  onDrop(e: DragEvent<HTMLElement>): void;
}

function besideTarget(box: PlacedBox, x: number, y: number, splitAt: SplitAt | undefined): DropTarget | undefined {
  if (!splitAt || y < box.y || y > box.y + box.height) return undefined;
  const quarter = box.width / 4;
  const side = x >= box.x && x < box.x + quarter ? 'left' : x > box.x + box.width - quarter && x <= box.x + box.width ? 'right' : undefined;
  const split = side && splitAt(box, x);
  return side && split ? { id: box.id, where: side === 'left' ? 'before' : 'after', beside: true, side, split } : undefined;
}

/** The box nearest to the point (page pixels), and which half of it the point is in, or the beside quarter. */
export function dropTargetAt(boxes: readonly PlacedBox[], x: number, y: number, splitAt?: SplitAt): DropTarget | undefined {
  let best: PlacedBox | undefined;
  let bestDistance = Infinity;
  for (const box of boxes) {
    const dx = x < box.x ? box.x - x : x > box.x + box.width ? x - box.x - box.width : 0;
    const dy = y < box.y ? box.y - y : y > box.y + box.height ? y - box.y - box.height : 0;
    const distance = dx * dx + dy * dy;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = box;
    }
  }
  if (!best) return undefined;
  return besideTarget(best, x, y, splitAt) ?? { id: best.id, where: y < best.y + best.height / 2 ? 'before' : 'after' };
}

function dragKind(e: DragEvent): 'move' | 'add' | undefined {
  const types = Array.from(e.dataTransfer.types);
  if (types.includes(BLOCK_DRAG_TYPE)) return 'move';
  return types.includes(ADD_DRAG_TYPE) ? 'add' : undefined;
}

export interface DropActions {
  boxes: readonly PlacedBox[];
  /** Converts a client point to page pixels. */
  toPage(clientX: number, clientY: number): { x: number; y: number };
  slotOf(target: Insertion): number;
  move(id: string, slot: number): void;
  add(kind: AddKind, slot: number): void;
  splitAt?: SplitAt;
  moveBeside?(id: string, drop: BesideDrop): void;
  addBeside?(kind: AddKind, drop: BesideDrop): void;
}

function besideDrop(target: DropTarget | undefined): BesideDrop | undefined {
  return target?.side && target.split ? { id: target.id, side: target.side, first: target.split.first, second: target.split.second } : undefined;
}

function sameTarget(a: DropTarget | undefined, b: DropTarget | undefined): boolean {
  return a?.id === b?.id && a?.where === b?.where && a?.side === b?.side && a?.split?.x === b?.split?.x;
}

export function useCanvasDrop(actions: DropActions): DropHandlers {
  const [target, setTarget] = useState<DropTarget | undefined>();
  const at = (e: DragEvent): DropTarget | undefined => {
    const p = actions.toPage(e.clientX, e.clientY);
    return dropTargetAt(actions.boxes, p.x, p.y, actions.splitAt);
  };
  return {
    target,
    onDragOver(e) {
      const kind = dragKind(e);
      if (!kind) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = kind === 'move' ? 'move' : 'copy';
      const next = at(e);
      if (!sameTarget(next, target)) setTarget(next);
    },
    onDragLeave(e) {
      if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setTarget(undefined);
    },
    onDrop(e) {
      const kind = dragKind(e);
      setTarget(undefined);
      if (!kind) return;
      e.preventDefault();
      const where = at(e);
      const beside = besideDrop(where);
      const slot = where ? actions.slotOf(where) : Number.MAX_SAFE_INTEGER;
      if (kind === 'move') {
        const id = e.dataTransfer.getData(BLOCK_DRAG_TYPE);
        if (beside && actions.moveBeside) actions.moveBeside(id, beside);
        else actions.move(id, slot);
      } else {
        const added = e.dataTransfer.getData(ADD_DRAG_TYPE);
        if (!isAddKind(added)) return;
        if (beside && actions.addBeside) actions.addBeside(added, beside);
        else actions.add(added, slot);
      }
    },
  };
}
