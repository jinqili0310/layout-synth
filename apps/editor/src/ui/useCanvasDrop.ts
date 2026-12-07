/**
 * Dropping on the canvas: a block dragged by its tab (or from the outline) moves, a palette item is added. The
 * drop goes before or after the box under the pointer, whichever half it is in.
 */
import { useState, type DragEvent } from 'react';
import type { PlacedBox } from '../model/geometry';
import type { Insertion } from '../model/insertion';
import { isAddKind, type AddKind } from '../model/labels';
import { ADD_DRAG_TYPE } from './AddTab';
import { BLOCK_DRAG_TYPE } from './SelectionChrome';

export interface DropHandlers {
  target: Insertion | undefined;
  onDragOver(e: DragEvent<HTMLElement>): void;
  onDragLeave(e: DragEvent<HTMLElement>): void;
  onDrop(e: DragEvent<HTMLElement>): void;
}

/** The box nearest to the point (page pixels), and which half of it the point is in. */
export function dropTargetAt(boxes: readonly PlacedBox[], x: number, y: number): Insertion | undefined {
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
  return { id: best.id, where: y < best.y + best.height / 2 ? 'before' : 'after' };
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
}

export function useCanvasDrop(actions: DropActions): DropHandlers {
  const [target, setTarget] = useState<Insertion | undefined>();
  const at = (e: DragEvent): Insertion | undefined => {
    const p = actions.toPage(e.clientX, e.clientY);
    return dropTargetAt(actions.boxes, p.x, p.y);
  };
  return {
    target,
    onDragOver(e) {
      const kind = dragKind(e);
      if (!kind) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = kind === 'move' ? 'move' : 'copy';
      const next = at(e);
      if (next?.id !== target?.id || next?.where !== target?.where) setTarget(next);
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
      const slot = where ? actions.slotOf(where) : Number.MAX_SAFE_INTEGER;
      if (kind === 'move') actions.move(e.dataTransfer.getData(BLOCK_DRAG_TYPE), slot);
      else {
        const added = e.dataTransfer.getData(ADD_DRAG_TYPE);
        if (isAddKind(added)) actions.add(added, slot);
      }
    },
  };
}
