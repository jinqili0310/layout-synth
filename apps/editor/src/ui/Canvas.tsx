/**
 * The page at the chosen width. A page wider than the panel is scaled down to fit (positions are still the
 * solver's, in page pixels), and only the boxes near the visible part are drawn, so 1,000-block pages scroll.
 */
import type { Block } from '@layout-synth/layout';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { boxesInView, type Placement } from '../model/geometry';
import { PageBoxes } from './PageBoxes';

/** The page's own top and bottom padding (SPEC 5.1 leaves it to the renderer). */
export const PAGE_PADDING = 40;
const OVERSCAN = 600;

export interface CanvasProps {
  placement: Placement | undefined;
  blocks: ReadonlyMap<string, Block>;
  /** Draw every box, not just those near the view (the parity check uses this). */
  drawAll: boolean;
  outlines: boolean;
  foldHeight: number | undefined;
  selected: string | undefined;
  onSelect(id: string): void;
  onPanelWidth(width: number): void;
  children?: ReactNode;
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

export function Canvas({ placement, blocks, drawAll, outlines, foldHeight, selected, onSelect, onPanelWidth, children }: CanvasProps) {
  const { ref, view } = usePanel(onPanelWidth);
  const w = placement?.w ?? 0;
  const scale = view.width > 0 && w > view.width ? view.width / w : 1;
  const pageHeight = (placement?.height ?? 0) + 2 * PAGE_PADDING;
  const visible = useMemo(() => {
    if (!placement) return [];
    if (drawAll) return placement.boxes;
    const top = view.top / scale - PAGE_PADDING - OVERSCAN;
    const bottom = (view.top + view.height) / scale - PAGE_PADDING + OVERSCAN;
    return boxesInView(placement.boxes, top, bottom);
  }, [placement, drawAll, view.top, view.height, scale]);

  return (
    <div className="canvas-panel" ref={ref} data-testid="canvas">
      {children}
      {placement && (
        <div className="canvas-stage" style={{ width: w * scale, height: pageHeight * scale }}>
          <div
            className={outlines ? 'lp-page lp-outlines' : 'lp-page'}
            data-testid="page"
            data-width={w}
            data-scale={scale}
            style={{ width: w, height: pageHeight, transform: `scale(${scale})` }}
          >
            <div className="lp-content" style={{ top: PAGE_PADDING }}>
              <PageBoxes boxes={visible} blocks={blocks} selected={selected} onSelect={onSelect} />
            </div>
            {foldHeight !== undefined && <div className="lp-fold" style={{ top: foldHeight }}><span>{`fold at ${foldHeight}px`}</span></div>}
          </div>
        </div>
      )}
    </div>
  );
}
