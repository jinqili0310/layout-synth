/**
 * The section bar's place on the canvas (R57, R61): next to the section it acts on, where it covers no block and no
 * other chrome (model/sectionBarPlace.ts), sticky by what shows of the section once its top has scrolled away. Blocks come from the placement;
 * the chrome around the selected block and the menu bar's editor are measured on the stage, since their size depends
 * on their text. The bar is hidden while a block is dragged, so it never covers a drop place.
 */
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { PAGE_PADDING } from '../export/types';
import type { Area } from '../model/gaps';
import type { SectionSpan } from '../model/sections';
import { BAR_HEIGHT, sectionBarPlace, type Rect } from '../model/sectionBarPlace';

/** Space between the bar and its region's edges, screen pixels (canvas.css `.section-bar-slot`). */
export const BAR_INSET = 12;
const GAP_REACH = 16;
/** Chrome the bar keeps clear of, measured on the stage. */
const CHROME = '.chrome-outline, .chrome-tab, .chrome-caption, .chrome .plus, .resize-edge, .resize-dot, .menu-editor';

export interface SectionAnchorProps {
  span: SectionSpan;
  /** The page's width, page pixels. */
  width: number;
  scale: number;
  /** The visible part of the stage, screen pixels. */
  view: { top: number; bottom: number };
  /** Every block's box and the selected gap, page pixels from the content top: the bar covers none of them. */
  boxes: readonly Area[];
  gap: Area | undefined;
  dragging: boolean;
  children: ReactNode;
}

interface Measured {
  chrome: Rect[];
  bounds: { top: number; left: number; right: number };
}

const NONE: Measured = { chrome: [], bounds: { top: 0, left: 0, right: 0 } };

const rectIn = (el: Element, origin: DOMRect): Rect => {
  const r = el.getBoundingClientRect();
  return { left: r.left - origin.left, top: r.top - origin.top, right: r.right - origin.left, bottom: r.bottom - origin.top };
};

/** The chrome on the stage and how far the canvas reaches, re-read after every render and when the bar resizes. */
function useMeasured(anchor: RefObject<HTMLDivElement | null>, bar: RefObject<HTMLDivElement | null>): Measured {
  const [measured, setMeasured] = useState<Measured>(NONE);
  const read = (): void => {
    const stage = anchor.current?.parentElement;
    const panel = stage?.parentElement;
    if (!stage || !panel || !bar.current) return;
    const origin = stage.getBoundingClientRect();
    const box = panel.getBoundingClientRect();
    const chrome = [...stage.querySelectorAll(CHROME)].map((el) => rectIn(el, origin)).filter((r) => r.right > r.left);
    const next: Measured = {
      chrome,
      bounds: { top: box.top - panel.scrollTop - origin.top + 2, left: box.left - origin.left, right: box.left + panel.clientWidth - origin.left },
    };
    setMeasured((m) => (JSON.stringify(m) === JSON.stringify(next) ? m : next));
  };
  useLayoutEffect(read);
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return undefined;
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return measured;
}

const onStage = (a: Area, scale: number, reach = 0): Rect => ({
  left: a.x * scale - reach,
  right: (a.x + a.width) * scale + reach,
  top: (a.y + PAGE_PADDING) * scale - reach,
  bottom: (a.y + a.height + PAGE_PADDING) * scale + reach,
});

export function SectionAnchor({ span, width, scale, view, boxes, gap, dragging, children }: SectionAnchorProps) {
  const anchor = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const { chrome, bounds } = useMeasured(anchor, bar);
  const blocks = useMemo(() => boxes.map((b) => onStage(b, scale)), [boxes, scale]);
  const section: Rect = { left: 0, right: width * scale, top: (span.top + PAGE_PADDING) * scale, bottom: (span.top + span.height + PAGE_PADDING) * scale };
  const obstacles = [...blocks, ...chrome, ...(gap ? [onStage(gap, scale, GAP_REACH)] : [])];
  const { where, region } = sectionBarPlace({ section, barHeight: BAR_HEIGHT, inset: BAR_INSET, view, bounds, obstacles });
  const style = { left: region.left, top: region.top, width: region.right - region.left, height: region.bottom - region.top };
  return (
    <div ref={anchor} className={dragging ? 'section-anchor dragging' : 'section-anchor'} data-testid="section-anchor" data-section={span.key} data-where={where} style={style}>
      <div ref={bar} className="section-bar-slot">{children}</div>
    </div>
  );
}
