/**
 * The page at the chosen width on a grey workspace, scaled to fit (times the zoom); positions are still the
 * solver's, in page pixels. Only the boxes near the visible part are drawn, so 1,000-block pages scroll. The
 * editing layers come from CanvasLayers.tsx: one inside the scaled page (the text editor), one over it at
 * screen size (selection chrome).
 */
import type { Block } from '@layout-synth/layout';
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { boxesInView, type PlacedBox, type Placement } from '../model/geometry';
import type { SectionTone } from '../model/doc';
import type { Placeholder } from '../model/page';
import type { Band } from '../model/sections';
import { PAGE_PADDING } from '../export/types';
import { GridLines, GridUnderlay } from './GridOverlay';
import { PageBoxes } from './PageBoxes';
import { InsertLine, screenRect } from './SelectionChrome';
import { useCanvasDrop, type DropActions } from './useCanvasDrop';

export { PAGE_PADDING };
/** Space around the page on the workspace, each side. */
export const GUTTER = 32;
const OVERSCAN = 600;
const EMPTY_HEIGHT = 360;

export interface CanvasProps {
  placement: Placement | undefined;
  blocks: ReadonlyMap<string, Block>;
  placeholders: ReadonlyMap<string, Placeholder>;
  editingId: string | undefined;
  /** Section colours: bands behind the sections, and each coloured block's tone. */
  bands: readonly Band[];
  tones: ReadonlyMap<string, SectionTone>;
  scale: number;
  /** Draw every box, not just those near the view (the parity check uses this). */
  drawAll: boolean;
  outlines: boolean;
  /** Draw the grid overlay (editing only; Preview and Download never draw it). */
  grid: boolean;
  foldHeight: number | undefined;
  /** Scroll this block into view whenever `n` changes. */
  reveal: { id: string; n: number } | undefined;
  empty: ReactNode;
  pageLayer: ReactNode;
  screenLayer: ReactNode;
  drop: Omit<DropActions, 'boxes' | 'toPage'>;
  onSelect(id: string): void;
  onEdit(id: string): void;
  onBackground(): void;
  onPanelWidth(width: number): void;
}

function usePanel(onPanelWidth: (width: number) => void) {
  const ref = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ width: 0, top: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let frame = 0;
    const read = (): void => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setView({ width: el.clientWidth, top: el.scrollTop, height: el.clientHeight }));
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
  const { ref, view } = usePanel(props.onPanelWidth);
  const stage = useRef<HTMLDivElement>(null);
  const w = placement?.w ?? 0;
  const pageHeight = Math.max((placement?.height ?? 0) + 2 * PAGE_PADDING, placement?.boxes.length === 0 ? EMPTY_HEIGHT : 0);
  const boxes = useMemo(() => placement?.boxes ?? [], [placement]);
  const top = drawAll ? -Infinity : (view.top - GUTTER) / scale - PAGE_PADDING - OVERSCAN;
  const bottom = drawAll ? Infinity : (view.top - GUTTER + view.height) / scale - PAGE_PADDING + OVERSCAN;
  const visible = useMemo(() => (drawAll ? boxes : boxesInView(boxes, top, bottom)), [boxes, drawAll, top, bottom]);
  useReveal(ref, boxes, scale, props.reveal);
  const toPage = useCallback((clientX: number, clientY: number) => {
    const rect = stage.current?.getBoundingClientRect();
    return { x: (clientX - (rect?.left ?? 0)) / scale, y: (clientY - (rect?.top ?? 0)) / scale - PAGE_PADDING };
  }, [scale]);
  const drop = useCanvasDrop({ ...props.drop, boxes, toPage });
  const dropBox = drop.target && boxes.find((b) => b.id === drop.target?.id);
  const onBackground = (e: MouseEvent<HTMLElement>): void => {
    if (!(e.target instanceof Element) || !e.target.closest('.lp-hit, .chrome, .lp-editor')) props.onBackground();
  };

  return (
    <div className="canvas-panel" ref={ref} data-testid="canvas" data-gutter={GUTTER} onMouseDown={onBackground}>
      {placement && (
        <div ref={stage} className="canvas-stage" data-testid="canvas-stage" style={{ width: w * scale, height: pageHeight * scale }} onDragOver={drop.onDragOver} onDragLeave={drop.onDragLeave} onDrop={drop.onDrop}>
          <div
            className={props.outlines ? 'lp-page lp-outlines' : 'lp-page'}
            data-testid="page"
            data-width={w}
            data-scale={scale}
            style={{ width: w, height: pageHeight, transform: `scale(${scale})` }}
          >
            {props.bands.map((band) => (
              <div key={band.key} className={`lp-band lp-tone-${band.tone}`} data-testid="band" data-tone={band.tone} style={{ top: PAGE_PADDING + band.top, height: band.height }} />
            ))}
            {props.grid && <GridUnderlay placement={placement} pageHeight={pageHeight} scale={scale} top={top} bottom={bottom} />}
            <div className="lp-content" style={{ top: PAGE_PADDING }}>
              <PageBoxes boxes={visible} blocks={props.blocks} placeholders={props.placeholders} editingId={props.editingId} tones={props.tones} onSelect={props.onSelect} onEdit={props.onEdit} />
              {props.pageLayer}
            </div>
            {props.grid && <GridLines placement={placement} pageHeight={pageHeight} scale={scale} top={top} bottom={bottom} />}
            {boxes.length === 0 && props.empty}
            {props.foldHeight !== undefined && <div className="lp-fold" style={{ top: props.foldHeight }}><span>{`fold at ${props.foldHeight}px`}</span></div>}
          </div>
          {props.screenLayer}
          {dropBox && drop.target && !drop.target.split && <InsertLine rect={screenRect(dropBox, scale, PAGE_PADDING)} where={drop.target.where} testId="drop-line" />}
          {dropBox && drop.target?.split && (
            <div
              className={drop.target.split.kind === 'guide' ? 'drop-snap guide' : 'drop-snap'} data-testid="drop-snap" data-snap-x={drop.target.split.x} data-side={drop.target.side}
              style={{ left: drop.target.split.x * scale, top: (dropBox.y + PAGE_PADDING) * scale - 8, height: dropBox.height * scale + 16 }}
            >
              <span>{`Beside: ${drop.target.split.label}`}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
