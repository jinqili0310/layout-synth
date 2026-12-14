/**
 * The reflow preview while a block is moved (docs/editor/grid.md, "Moving blocks"): when the pointer rests on a
 * legal target for PREVIEW_DELAY_MS, the page the drop would give (model/moveDrop.ts, the same function the drop
 * uses) is solved by a second solver worker, incrementally from the page it solved last, and its boxes are drawn
 * faintly. Dragging never waits for it: the main thread only sends the edit, and a reply to a target the pointer
 * has already left is dropped, which is the cancel.
 */
import type { Block, LayoutPage } from '@layout-synth/layout';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EditorDoc } from '../model/doc';
import type { DropTarget } from '../model/dropJudge';
import { placeLayout, type PlacedBox } from '../model/geometry';
import { docAfterDrop } from '../model/moveDrop';
import { derivePage } from '../model/page';
import { diffBlocks } from '../model/pageDiff';
import { LayoutSession, workerChannel, type SessionState } from '../worker/session';

export const PREVIEW_DELAY_MS = 150;

export interface PreviewBoxes {
  /** The legal target (dropJudge.ts key) it is the preview of. */
  key: string;
  boxes: readonly PlacedBox[];
  /** From the pointer coming to rest on the target to the solved layout. */
  ms: number;
}

export interface MovePreview {
  shown: PreviewBoxes | undefined;
  /** The pointer is on target `key` (undefined: on no legal target), dropping block `id` there. */
  hover(id: string, key: string | undefined, target: DropTarget | undefined): void;
  /** The move started: solve the page as it is, so the first preview is one small edit. */
  begin(): void;
  end(): void;
}

interface Wanted {
  key: string;
  page: LayoutPage;
  since: number;
}

function boxesOf(state: SessionState, wanted: Wanted | undefined, width: number): PreviewBoxes | undefined {
  if (!wanted || !state.layout || !state.page) return undefined;
  // A page equal to the one sent last is not sent again, so the session still holds the earlier, equal page.
  const same = state.page === wanted.page || (state.pending === 0 && diffBlocks(state.page.blocks, wanted.page.blocks).kind === 'none');
  if (!same) return undefined;
  const blocks = new Map<string, Block>(wanted.page.blocks.map((b) => [b.id, b]));
  return { key: wanted.key, boxes: placeLayout(state.layout, blocks, wanted.page, width).boxes, ms: Math.round(performance.now() - wanted.since) };
}

export function usePreviewSession(): { session(): LayoutSession; state: SessionState | undefined } {
  const [state, setState] = useState<SessionState | undefined>();
  const ref = useRef<{ worker: Worker; session: LayoutSession } | undefined>(undefined);
  useEffect(() => () => ref.current?.worker.terminate(), []);
  const session = useCallback((): LayoutSession => {
    if (!ref.current) {
      const worker = new Worker(new URL('../worker/solver.worker.ts', import.meta.url), { type: 'module' });
      ref.current = { worker, session: new LayoutSession(workerChannel(worker), setState) };
    }
    return ref.current.session;
  }, []);
  return { session, state };
}

export function useMovePreview(doc: EditorDoc, width: number): MovePreview {
  const { session, state } = usePreviewSession();
  const [wanted, setWanted] = useState<Wanted | undefined>();
  const current = useRef({ doc, key: undefined as string | undefined, timer: 0 });
  current.current.doc = doc;
  useEffect(() => () => window.clearTimeout(current.current.timer), []);

  const hover = useCallback((id: string, key: string | undefined, target: DropTarget | undefined): void => {
    const c = current.current;
    if (key === c.key) return;
    c.key = key;
    window.clearTimeout(c.timer);
    setWanted(undefined);
    if (key === undefined || !target) return;
    const since = performance.now() + PREVIEW_DELAY_MS;
    c.timer = window.setTimeout(() => {
      const page = derivePage(docAfterDrop(c.doc, id, target)).drawn;
      setWanted({ key, page, since });
      session().sync(page);
    }, PREVIEW_DELAY_MS);
  }, [session]);

  const begin = useCallback((): void => session().sync(derivePage(current.current.doc).drawn), [session]);
  const end = useCallback((): void => {
    window.clearTimeout(current.current.timer);
    current.current.key = undefined;
    setWanted(undefined);
  }, []);

  const shown = useMemo(() => (state ? boxesOf(state, wanted, width) : undefined), [state, wanted, width]);
  return { shown, hover, begin, end };
}
