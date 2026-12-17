/**
 * The live drag preview (useLiveDrag.ts) as each drag on the canvas is told about it: a block moved by the pointer
 * (useBlockMove.ts), a palette block dragged onto the page (useCanvasDrop.ts), a block's side dragged
 * (ResizeHandles.tsx), a gap dragged (useGapDrag.ts) and a block dragged from the page outline (outlineDrag.ts). Each tells it what the pointer is on, and at the drop
 * asks what to commit: the gesture shown, so the drop gives exactly the page on screen.
 */
import { useMemo, useRef } from 'react';
import type { DocBlock } from '../model/doc';
import type { DropTarget } from '../model/dropJudge';
import type { PlacedBox } from '../model/geometry';
import { gestureKey, type Gesture } from '../model/liveDrag';
import type { Steps } from '../model/spacing';
import { outlinePreview, type OutlinePreview } from './outlineDrag';
import type { LiveDragApi } from './useLiveDrag';

export interface PreviewBoxes {
  /** The legal target (dropJudge.ts key) or the steps it is the page of. */
  key: string;
  boxes: readonly PlacedBox[];
  /** From the page being sent to the solver to its layout. */
  ms: number;
}

/** Told where the move is, so the page at the target under the pointer is drawn live. */
export interface MovePreview {
  shown: PreviewBoxes | undefined;
  begin(): void;
  /** The pointer is on target `key` (undefined: on no legal target), dropping block `id` there. */
  hover(id: string, key: string | undefined, target: DropTarget | undefined): void;
  /** The drop: the target shown, to commit (undefined: none was shown yet). */
  drop(): DropTarget | undefined;
  /** The move was cancelled: the page as it was. */
  end(): void;
}

export interface SpacingPreview {
  shown: PreviewBoxes | undefined;
  begin(): void;
  hover(steps: Steps | undefined): void;
  drop(): Steps | undefined;
  end(): void;
}

export interface AddPreview {
  begin(): void;
  hover(block: DocBlock, target: DropTarget | undefined): void;
  drop(): { block: DocBlock; target: DropTarget } | undefined;
  end(): void;
}

export interface ResizePreview {
  begin(): void;
  hover(span: number | undefined): void;
  drop(): number | undefined;
  end(): void;
}

function shownOf(live: LiveDragApi, key: string | undefined): PreviewBoxes | undefined {
  const view = live.view;
  return view && key !== undefined ? { key, boxes: view.placement.boxes, ms: view.ms } : undefined;
}

/** For a block moved on the canvas; `shown` carries the drop judge's key of the target on screen. */
export function movePreview(live: LiveDragApi, keys: Map<string, string>): MovePreview {
  return {
    shown: shownOf(live, live.view && keys.get(live.view.key)),
    begin: () => {
      keys.clear();
      live.begin();
    },
    hover: (id, key, target) => {
      const g: Gesture | undefined = key !== undefined && target ? { kind: 'move', id, target } : undefined;
      if (g && key !== undefined) keys.set(gestureKey(g), key);
      live.want(g);
    },
    drop: () => {
      const g = live.finish();
      return g?.kind === 'move' ? g.target : undefined;
    },
    end: live.cancel,
  };
}

export function spacingPreview(live: LiveDragApi): SpacingPreview {
  const view = live.view;
  return {
    shown: shownOf(live, view?.key.startsWith('gap:') ? view.key.slice(4) : undefined),
    begin: live.begin,
    hover: (steps) => live.want(steps && { kind: 'gap', steps }),
    drop: () => {
      const g = live.finish();
      return g?.kind === 'gap' ? g.steps : undefined;
    },
    end: live.cancel,
  };
}

export function addPreview(live: LiveDragApi): AddPreview {
  return {
    begin: live.begin,
    hover: (block, target) => live.want(target && { kind: 'add', block, target }),
    drop: () => {
      const g = live.finish();
      return g?.kind === 'add' ? { block: g.block, target: g.target } : undefined;
    },
    end: live.cancel,
  };
}

export function resizePreview(live: LiveDragApi, id: string): ResizePreview {
  return {
    begin: live.begin,
    hover: (span) => live.want(span === undefined ? undefined : { kind: 'resize', id, span }),
    drop: () => {
      const g = live.finish();
      return g?.kind === 'resize' ? g.span : undefined;
    },
    end: live.cancel,
  };
}

export interface LiveWatches {
  move: MovePreview;
  outline: OutlinePreview;
  add: AddPreview;
  spacing: SpacingPreview;
  resize(id: string): ResizePreview;
}

/** Every drag's view of the one live preview, remade with each frame so `shown` is current. */
export function useLiveWatches(live: LiveDragApi): LiveWatches {
  const keys = useRef(new Map<string, string>()).current;
  return useMemo(() => {
    const move = movePreview(live, keys);
    return { move, outline: outlinePreview(live, move), add: addPreview(live), spacing: spacingPreview(live), resize: (id: string) => resizePreview(live, id) };
  }, [live, keys]);
}
