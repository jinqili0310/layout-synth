/**
 * The reflow preview while a gap is dragged (docs/editor/spacing.md): once the pointer has rested on an allowed
 * step for PREVIEW_DELAY_MS, the page with that step is solved by the preview worker (usePreviewSession) and its
 * boxes are drawn faintly, the same way a block move is previewed. A reply for a step the pointer has left is
 * dropped. The page solved is the one a drop commits (withSteps), so the drop gives exactly the preview.
 */
import type { Block, LayoutPage } from '@layout-synth/layout';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EditorDoc } from '../model/doc';
import { placeLayout } from '../model/geometry';
import { derivePage } from '../model/page';
import { diffBlocks } from '../model/pageDiff';
import { withSteps, type Steps } from '../model/spacing';
import type { SessionState } from '../worker/session';
import { PREVIEW_DELAY_MS, usePreviewSession, type PreviewBoxes } from './useMovePreview';

export interface SpacingPreview {
  shown: PreviewBoxes | undefined;
  hover(steps: Steps | undefined): void;
  end(): void;
}

interface Wanted {
  key: string;
  page: LayoutPage;
  since: number;
}

function samePage(a: LayoutPage, b: LayoutPage): boolean {
  if (a === b) return true;
  const style = (p: LayoutPage): string => JSON.stringify([p.heuristic, p.variant, p.density, p.spacing ?? {}]);
  return style(a) === style(b) && diffBlocks(a.blocks, b.blocks).kind === 'none';
}

function boxesOf(state: SessionState, wanted: Wanted | undefined, width: number): PreviewBoxes | undefined {
  if (!wanted || !state.layout || !state.page || state.pending > 0 || !samePage(state.page, wanted.page)) return undefined;
  const blocks = new Map<string, Block>(wanted.page.blocks.map((b) => [b.id, b]));
  return { key: wanted.key, boxes: placeLayout(state.layout, blocks, wanted.page, width).boxes, ms: Math.round(performance.now() - wanted.since) };
}

export function useSpacingPreview(doc: EditorDoc, width: number): SpacingPreview {
  const { session, state } = usePreviewSession();
  const [wanted, setWanted] = useState<Wanted | undefined>();
  const current = useRef({ doc, key: undefined as string | undefined, timer: 0 });
  current.current.doc = doc;
  useEffect(() => () => window.clearTimeout(current.current.timer), []);

  const hover = useCallback((steps: Steps | undefined): void => {
    const c = current.current;
    const key = steps && JSON.stringify(steps);
    if (key === c.key) return;
    c.key = key;
    window.clearTimeout(c.timer);
    setWanted(undefined);
    if (!steps || !key) return;
    const since = performance.now() + PREVIEW_DELAY_MS;
    c.timer = window.setTimeout(() => {
      const page = derivePage(withSteps(c.doc, steps)).drawn;
      setWanted({ key, page, since });
      session().sync(page);
    }, PREVIEW_DELAY_MS);
  }, [session]);

  const end = useCallback((): void => {
    window.clearTimeout(current.current.timer);
    current.current.key = undefined;
    setWanted(undefined);
  }, []);

  const shown = useMemo(() => (state ? boxesOf(state, wanted, width) : undefined), [state, wanted, width]);
  return useMemo(() => ({ shown, hover, end }), [shown, hover, end]);
}
