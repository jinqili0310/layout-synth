/**
 * The page at the chosen width on a grey workspace, scaled to fit (times the zoom); positions are still the
 * solver's, in page pixels. Only the boxes near the visible part are drawn, so 1,000-block pages scroll. The
 * editing layers come from CanvasLayers.tsx: one inside the scaled page (the text editor), one over it at
 * screen size (selection chrome). Blocks move by grabbing them (useBlockMove.ts) to the legal spots only
 * (model/dropJudge.ts); the cues come from MoveLayer.tsx. While any drag goes on, the page the drop would give is
 * drawn instead of the page (`live`, useLiveDrag.ts), its boxes sliding between solved positions (`useBoxMotion`,
 * previewLayer.ts); the targets and cues stay those of the page itself.
 */
import type { Block, Heuristic } from '@layout-synth/layout';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import type { DropContext, DropSubject } from '../model/dropJudge';
import { judgeDrop, legalTargets, sectionAreas } from '../model/dropJudge';
import { useBoxMotion } from './previewLayer';
import { boxesInView, type PlacedBox, type Placement } from '../model/geometry';
import type { SectionTone } from '../model/doc';
import type { Pack } from '../theme/packs';
import type { Placeholder } from '../model/page';
import { bottomPadding, type Band, type SectionSpan } from '../model/sections';
import type { ScrollView } from '../model/readingSection';
import type { Area, GapRect } from '../model/gaps';
import type { Steps } from '../model/spacing';
import { PAGE_PADDING } from '../export/types';
import type { BackToTop } from '../model/backToTop';
import { BackToTopMarker } from './BackToTopMarker';
import { GapLayer } from './GapLayer';
import { MoveLayer } from './MoveLayer';
import { PageBoxes } from './PageBoxes';
import { SectionAnchor } from './SectionAnchor';
import { useBlockMove } from './useBlockMove';
import { useGapDrag } from './useGapDrag';
import type { AddPreview, MovePreview, SpacingPreview } from './liveWatch';
import { commitMove, useCanvasDrop, type DropActions, type DropJudge } from './useCanvasDrop';
import type { LiveDragApi } from './useLiveDrag';

export { PAGE_PADDING };
/** Space around the page on the workspace, each side. */
export const GUTTER = 32;
const OVERSCAN = 600;
const EMPTY_HEIGHT = 360;

export interface CanvasProps {
  placement: Placement | undefined;
  blocks: ReadonlyMap<string, Block>;
  placeholders: ReadonlyMap<string, Placeholder>;
  captions: ReadonlyMap<string, Placeholder>;
  editingId: string | undefined;
  /** Section colours: bands behind the sections, and each coloured block's tone. */
  bands: readonly Band[];
  tones: ReadonlyMap<string, SectionTone>;
  /** The theme pack: its colours are paint only; its fonts are already in the page the layout was built from. */
  pack: Pack;
  scale: number;
  /** Draw every box, not just those near the view (the parity check uses this). */
  drawAll: boolean;
  outlines: boolean;
  selectedId: string | undefined;
  foldHeight: number | undefined;
  /** The site's "Back to top" button, marked where it will sit. */
  backToTop?: BackToTop;
  /** Scroll this block into view whenever `n` changes. */
  reveal: { id: string; n: number } | undefined;
  empty: ReactNode;
  pageLayer: ReactNode;
  screenLayer: ReactNode;
  /** Section chrome (SectionChrome.tsx), drawn under the selection chrome; `sectionArea` keeps gaps out of it. */
  sectionLayer?: ReactNode;
  sectionArea?: Area;
  /** The section bar (SectionBar.tsx), anchored to the top right of the section it acts on (R57). */
  sectionBar?: { span: SectionSpan; bar: ReactNode };
  drop: DropActions;
  /** Where blocks may be dropped (undefined before the page is laid out), and what a block is as a drop. */
  dropContext: DropContext | undefined;
  subjectOf(id: string): DropSubject | undefined;
  heuristicKey: string;
  /** The live drag preview: the page a drag would give, drawn while it goes on (useLiveDrag.ts). */
  live?: LiveDragApi;
  /** Tells the live preview where a block is moved, and a palette block added (liveWatch.ts). */
  movePreview?: MovePreview;
  addPreview?: AddPreview;
  /** The page's gaps as small blocks (GapLayer.tsx). */
  gaps: GapProps;
  /** A preview frame's key (previewLayer.ts): `placement` is a candidate layout, drawn without the editing chrome. */
  preview?: string;
  onSelect(id: string): void;
  onEdit(id: string, chip?: number): void;
  /** Where each button links to, for the buttons' tooltips (useButtonLinks.ts). */
  tips?: ReadonlyMap<string, readonly string[]>;
  onBackground(): void;
  onPanelWidth(width: number): void;
  /** The scroll view, reported at most once a frame (for the section bar). */
  onView?(view: ScrollView): void;
}

export interface GapProps {
  heuristic: Heuristic;
  steps: Steps;
  selected: GapRect | undefined;
  preview: SpacingPreview;
  onSelect(gap: GapRect): void;
  onCommit(steps: Steps): void;
}

function usePanel(onPanelWidth: (width: number) => void, onView: CanvasProps['onView'], contentHeight: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ width: 0, top: 0, height: 0 });
  const report = useRef(onView);
  report.current = onView;
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let frame = 0;
    const read = (): void => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        setView({ width: el.clientWidth, top: el.scrollTop, height: el.clientHeight });
        report.current?.({ top: el.scrollTop, height: el.clientHeight, scrollHeight: el.scrollHeight });
      });
    };
    const observer = new ResizeObserver(() => {
      onPanelWidth(el.clientWidth);
      read();
    });
    observer.observe(el);
    el.addEventListener('scroll', read, { passive: true });
    read();
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', read);
      cancelAnimationFrame(frame);
    };
  }, [onPanelWidth]);
  useEffect(() => {
    const el = ref.current;
    if (el) report.current?.({ top: el.scrollTop, height: el.clientHeight, scrollHeight: el.scrollHeight });
  }, [contentHeight]);
  return { ref, view };
}

function useReveal(panel: RefObject<HTMLDivElement | null>, boxes: readonly PlacedBox[], scale: number, reveal: CanvasProps['reveal']) {
  useEffect(() => {
    const el = panel.current;
    const box = reveal && boxes.find((b) => b.id === reveal.id);
    if (!el || !box) return;
    const top = GUTTER + (box.y + PAGE_PADDING) * scale;
    const bottom = top + box.height * scale;
    if (top < el.scrollTop + 40 || bottom > el.scrollTop + el.clientHeight - 40) el.scrollTo({ top: Math.max(0, top - 80) });
    // Only a new reveal request scrolls; later layout changes do not.
  }, [reveal?.n]);
}

export function Canvas(props: CanvasProps) {
  const { placement, scale, drawAll } = props;
  const stage = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const previewing = props.preview !== undefined;
  const w = placement?.w ?? 0;
  const lv = props.live?.view;
  const drawn = lv?.placement ?? placement;
  const pageHeight = Math.max(heightOf(placement), heightOf(lv?.placement), placement?.boxes.length === 0 ? EMPTY_HEIGHT : 0);
  const { ref, view } = usePanel(props.onPanelWidth, props.onView, pageHeight * scale);
  const boxes = useMemo(() => placement?.boxes ?? [], [placement]);
  const drawnBoxes = useMemo(() => drawn?.boxes ?? [], [drawn]);
  useBoxMotion(content, lv?.key ?? props.preview);
  useDrawnTime(props.live);
  const top = drawAll ? -Infinity : (view.top - GUTTER) / scale - PAGE_PADDING - OVERSCAN;
  const bottom = drawAll ? Infinity : (view.top - GUTTER + view.height) / scale - PAGE_PADDING + OVERSCAN;
  const seen = { top: (view.top - GUTTER) / scale - PAGE_PADDING, bottom: (view.top - GUTTER + view.height) / scale - PAGE_PADDING };
  const visible = useMemo(() => (drawAll ? drawnBoxes : boxesInView(drawnBoxes, top, bottom)), [drawnBoxes, drawAll, top, bottom]);
  useReveal(ref, boxes, scale, props.reveal);
  const judge = useJudge(stage, scale, props.dropContext, props.subjectOf);
  const drop = useCanvasDrop(props.drop, judge, props.addPreview, props.movePreview);
  const { drop: actions } = props;
  const move = useBlockMove(judge, useCallback((id, target) => commitMove(actions, id, target), [actions]), props.movePreview);
  const { gaps } = props;
  const gapDrag = useGapDrag({
    heuristic: gaps.heuristic, steps: gaps.steps, width: w, scale, local: judge.local, select: gaps.onSelect, commit: gaps.onCommit,
    hover: gaps.preview.hover, begin: gaps.preview.begin, drop: gaps.preview.drop, end: gaps.preview.end,
  });
  const grabbed = useRef<string | undefined>(undefined);
  const { onEdit, onSelect } = props;
  const onGrab = useCallback((e: PointerEvent<HTMLElement>, id: string) => {
    grabbed.current = props.selectedId === id ? id : undefined;
    move.start(e, id);
  }, [move.start, props.selectedId]);
  const onGrip = (e: PointerEvent<HTMLElement>): void => {
    const grip = e.target instanceof Element && !e.target.closest('button') ? e.target.closest<HTMLElement>('[data-grip]') : null;
    if (grip?.dataset.grip) move.start(e, grip.dataset.grip);
  };
  const onClickEdit = useCallback((id: string, chip?: number) => grabbed.current === id && onEdit(id, chip), [onEdit]);
  const onBackground = (e: MouseEvent<HTMLElement>): void => {
    if (!(e.target instanceof Element) || !e.target.closest('.lp-hit, .chrome, .lp-editor, .gap-hit, .section-bar')) props.onBackground();
  };

  return (
    <div className="canvas-panel" ref={ref} data-testid="canvas" data-gutter={GUTTER} onMouseDown={onBackground} onClickCapture={move.onClickCapture}>
      {placement && (
        <div ref={stage} className={props.live?.active ? 'canvas-stage lp-live' : 'canvas-stage'} data-testid="canvas-stage" style={{ width: w * scale, height: pageHeight * scale }} onPointerDown={onGrip} onDragOver={drop.onDragOver} onDragLeave={drop.onDragLeave} onDrop={drop.onDrop}>
          <div
            className={props.outlines ? 'lp-page lp-outlines' : 'lp-page'}
            data-testid="page"
            data-theme={props.pack.id}
            data-width={w}
            data-scale={scale}
            data-preview={props.preview}
            style={{ width: w, height: pageHeight, transform: `scale(${scale})` }}
          >
            {(lv?.bands ?? props.bands).map((band) => (
              <div key={band.key} className={`lp-band lp-tone-${band.tone}`} data-testid="band" data-tone={band.tone} style={{ top: PAGE_PADDING + band.top, height: band.height }} />
            ))}
            <div ref={content} className="lp-content" style={{ top: PAGE_PADDING }}>
              <PageBoxes boxes={visible} blocks={lv?.blocks ?? props.blocks} placeholders={lv?.placeholders ?? props.placeholders} captions={props.captions} editingId={props.editingId} tones={lv?.tones ?? props.tones} pack={props.pack} tips={props.tips} onSelect={onSelect} onEdit={onClickEdit} onEditNow={onEdit} onGrab={onGrab} />
              {props.pageLayer && !previewing && <div data-theme-skip="editor" style={{ display: 'contents' }}>{props.pageLayer}</div>}
            </div>
            {drawnBoxes.length === 0 && <div data-theme-skip="editor" style={{ display: 'contents' }}>{props.empty}</div>}
            {props.backToTop && <BackToTopMarker setting={props.backToTop} tier={placement.frame.tier} bottom={Math.min(pageHeight, seen.bottom + PAGE_PADDING)} />}
            {props.foldHeight !== undefined && <div className="lp-fold" style={{ top: props.foldHeight }}><span>{`fold at ${props.foldHeight}px`}</span></div>}
          </div>
          {!previewing && <GapLayer placement={placement} scale={scale} heuristic={gaps.heuristic} selected={gaps.selected} moving={(move.view ?? drop.view) !== undefined}
            drag={gapDrag} preview={gaps.preview.shown} range={drawAll ? undefined : { top, bottom }} view={seen} chromeOf={props.selectedId} keepOut={props.sectionArea && [props.sectionArea]} onSelect={gaps.onSelect}
          />}
          <LiveMark live={props.live} />
          {!previewing && props.sectionLayer}
          {props.sectionBar && (
            <SectionAnchor span={props.sectionBar.span} width={w} scale={scale} view={{ top: view.top - GUTTER, bottom: view.top - GUTTER + view.height }}
              selected={boxes.find((b) => b.id === props.selectedId)} gap={gaps.selected} dragging={(move.view ?? drop.view) !== undefined || props.live?.active === true}
            >{props.sectionBar.bar}</SectionAnchor>
          )}
          {!previewing && props.screenLayer}
          <MoveLayer placement={placement} scale={scale} heuristicKey={props.heuristicKey} view={move.view ?? drop.view} after={move.after}
            preview={props.movePreview?.shown} range={drawAll ? undefined : { top, bottom }}
          />
        </div>
      )}
    </div>
  );
}

/** The page's height on the canvas: the solved height, the top padding and the last section's bottom padding. */
function heightOf(p: Placement | undefined): number {
  return p ? p.height + PAGE_PADDING + bottomPadding(p.boxes, PAGE_PADDING) : 0;
}

/** The canvas drew a live frame: the main-thread time to build it and to render it, up to it being on screen. */
function useDrawnTime(live: LiveDragApi | undefined): void {
  const view = live?.view;
  useLayoutEffect(() => {
    if (view) live?.drawn(view.build + performance.now() - view.since);
  }, [view]);
}

/** The live frame on screen, for the e2e: its key, the solves so far, and the verifier's counts (?live-verify). */
function LiveMark({ live }: { live: LiveDragApi | undefined }) {
  const record = window.__liveDrag;
  return (
    <i
      hidden data-testid="live-frame" data-active={live?.active ? '1' : '0'} data-key={live?.view?.key ?? ''} data-ms={live?.view?.ms ?? ''}
      data-solves={record?.stats.solves ?? 0} data-frames={record?.stats.frames ?? 0} data-verified={record?.verified ?? 0} data-violations={record?.violations ?? 0}
    />
  );
}

/** Judges drops at client points against the page as drawn on the stage. */
function useJudge(stage: RefObject<HTMLDivElement | null>, scale: number, context: DropContext | undefined, subjectOf: (id: string) => DropSubject | undefined): DropJudge {
  return useMemo<DropJudge>(() => {
    const local = (clientX: number, clientY: number) => {
      const rect = stage.current?.getBoundingClientRect();
      return { left: clientX - (rect?.left ?? 0), top: clientY - (rect?.top ?? 0) };
    };
    return {
      local,
      subjectOf,
      empty: (context?.boxes.length ?? 0) === 0,
      targets: (subject) => (context ? legalTargets(context, subject) : []),
      sections: () => (context ? sectionAreas(context) : []),
      at: (subject, clientX, clientY) => {
        if (!context) return undefined;
        const p = local(clientX, clientY);
        return judgeDrop(context, subject, p.left / scale, p.top / scale - PAGE_PADDING);
      },
    };
  }, [stage, scale, context, subjectOf]);
}
