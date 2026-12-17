/**
 * A block dragged from the page outline ("On this page"), shown live like a drag on the canvas (docs/editor/grid.md,
 * "Live drag"): over the outline, the page with the block at the slot under the pointer; over the canvas, the page
 * with it on the legal target there (useCanvasDrop.ts). A drag's data can only be read at the drop, so the block
 * dragged is kept here for the previews until the drop or the drag's end.
 */
import type { MovePreview } from './liveWatch';
import type { LiveDragApi } from './useLiveDrag';

let dragged: string | undefined;

/** The block the outline is dragging, until a drop takes it or the drag ends. */
export function outlineDragged(): string | undefined {
  return dragged;
}

/** A drop took the drag: its end must not cancel the frame the drop holds. */
export function outlineDropped(): void {
  dragged = undefined;
}

export interface OutlinePreview {
  begin(id: string): void;
  /** Over the outline, the block moved to just before the block now at `slot` (undefined: off any slot). */
  hover(slot: number | undefined): void;
  /** The drop in the outline: the slot shown, to commit (undefined: none was shown yet). */
  drop(): number | undefined;
  /** The drag ended: the page as it was, unless a drop took it. */
  end(): void;
}

export function outlinePreview(live: LiveDragApi, move: MovePreview): OutlinePreview {
  return {
    begin: (id) => {
      dragged = id;
      move.begin();
    },
    hover: (slot) => {
      if (dragged !== undefined) live.want(slot === undefined ? undefined : { kind: 'slot', id: dragged, slot });
    },
    drop: () => {
      dragged = undefined;
      const g = live.finish();
      return g?.kind === 'slot' ? g.slot : undefined;
    },
    end: () => {
      if (dragged === undefined) return;
      dragged = undefined;
      move.end();
    },
  };
}
