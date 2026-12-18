/**
 * Reordering a list by dragging a row's handle, or with the arrow keys on a focused handle (R58; the menu's links in
 * the Site panel and on the menu bar). While a row is dragged the list shows it at the place it would drop, measured
 * against where the rows were when the drag began, so the rows do not jump under the pointer. A move is reported once,
 * on release, as `onMove(from, to)` with `to` the row's place in the list after the move; a keyboard move keeps the
 * focus on the moved row's handle.
 */
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MutableRefObject, type PointerEvent, type RefObject } from 'react';

export interface DragList {
  /** The list element (its children are the rows). */
  listRef: RefObject<HTMLOListElement | null>;
  /** The rows in the order to show them (the dragged one at its drop place), as indexes into the list. */
  order: number[];
  /** The index of the row being dragged. */
  dragging: number | null;
  handleProps(index: number): {
    'data-drag-handle': number;
    onPointerDown(e: PointerEvent<HTMLElement>): void;
    onKeyDown(e: KeyboardEvent<HTMLElement>): void;
  };
}

interface Drag {
  from: number;
  to: number;
  mids: number[];
}

/** Where the row from `from` drops for a pointer at `y`: after every other row whose middle is above it. */
export function dropIndex(mids: readonly number[], from: number, y: number): number {
  return mids.filter((mid, i) => i !== from && mid < y).length;
}

/** The list's indexes with the row at `from` moved to `to`. */
export function movedOrder(count: number, from: number, to: number): number[] {
  const rest = [...Array(count).keys()].filter((i) => i !== from);
  return [...rest.slice(0, to), from, ...rest.slice(to)];
}

function rowMids(list: HTMLElement | null): number[] {
  return [...(list?.children ?? [])].map((row) => {
    const r = row.getBoundingClientRect();
    return r.top + r.height / 2;
  });
}

/** Follows a pointer drag on the window and hands the move over on release. */
function useWindowDrag(drag: Drag | null, setDrag: (d: Drag | null) => void, onMove: (from: number, to: number) => void): void {
  const live = useRef(onMove);
  live.current = onMove;
  useEffect(() => {
    if (!drag) return undefined;
    const move = (e: globalThis.PointerEvent): void => {
      const to = dropIndex(drag.mids, drag.from, e.clientY);
      if (to !== drag.to) setDrag({ ...drag, to });
    };
    const up = (): void => {
      setDrag(null);
      if (drag.to !== drag.from) live.current(drag.from, drag.to);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [drag, setDrag]);
}

/** Puts the focus back on the handle at `focusNext` once the moved row has rendered. */
function useRefocus(listRef: RefObject<HTMLOListElement | null>, focusNext: MutableRefObject<number | null>): void {
  useLayoutEffect(() => {
    const at = focusNext.current;
    if (at === null) return;
    const handle = listRef.current?.querySelector<HTMLElement>(`[data-drag-handle="${at}"]`);
    if (handle) {
      handle.focus();
      focusNext.current = null;
    }
  });
}

export function useDragList(count: number, onMove: (from: number, to: number) => void): DragList {
  const [drag, setDrag] = useState<Drag | null>(null);
  const focusNext = useRef<number | null>(null);
  const listRef = useRef<HTMLOListElement>(null);

  useWindowDrag(drag, setDrag, onMove);
  useRefocus(listRef, focusNext);

  const handleProps = (index: number): ReturnType<DragList['handleProps']> => ({
    'data-drag-handle': index,
    onPointerDown: (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.focus();
      setDrag({ from: index, to: index, mids: rowMids(listRef.current) });
    },
    onKeyDown: (e) => {
      const delta = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
      if (delta === 0 || e.altKey || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      e.stopPropagation();
      const to = index + delta;
      if (to < 0 || to >= count) return;
      focusNext.current = to;
      onMove(index, to);
    },
  });

  const order = drag ? movedOrder(count, drag.from, drag.to) : [...Array(count).keys()];
  return { listRef, order, dragging: drag?.from ?? null, handleProps };
}
