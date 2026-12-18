/**
 * The section bar's place on the canvas (R57): a region over the section it acts on (model/sectionBarPlace.ts), the
 * bar sticky at the region's top right. It scrolls with the section and, while the section's top is above the view,
 * stays at the top of the part on screen; it is hidden while a block is dragged, so it never covers a drop place.
 */
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { PAGE_PADDING } from '../export/types';
import type { Area } from '../model/gaps';
import type { SectionSpan } from '../model/sections';
import { CHROME_REACH, sectionBarRegion, type Rect } from '../model/sectionBarPlace';

/** Space between the bar and the section's edges, screen pixels (canvas.css `.section-bar-slot`). */
export const BAR_INSET = 12;
const GAP_REACH = 16;

export interface SectionAnchorProps {
  span: SectionSpan;
  /** The page's width, page pixels. */
  width: number;
  scale: number;
  /** The visible part of the stage, screen pixels. */
  view: { top: number; bottom: number };
  /** The selected block's box and the selected gap, page pixels from the content top: the bar keeps clear of them. */
  selected: Area | undefined;
  gap: Area | undefined;
  dragging: boolean;
  children: ReactNode;
}

function useSize(): [RefObject<HTMLDivElement | null>, { width: number; height: number }] {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const read = (): void => setSize((s) => (s.width === el.offsetWidth && s.height === el.offsetHeight ? s : { width: el.offsetWidth, height: el.offsetHeight }));
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, size];
}

const onStage = (a: Area, scale: number, reach: { top: number; side: number; bottom: number }): Rect => ({
  left: a.x * scale - reach.side,
  right: (a.x + a.width) * scale + reach.side,
  top: (a.y + PAGE_PADDING) * scale - reach.top,
  bottom: (a.y + a.height + PAGE_PADDING) * scale + reach.bottom,
});

export function SectionAnchor({ span, width, scale, view, selected, gap, dragging, children }: SectionAnchorProps) {
  const [bar, size] = useSize();
  const section: Rect = { left: 0, right: width * scale, top: (span.top + PAGE_PADDING) * scale, bottom: (span.top + span.height + PAGE_PADDING) * scale };
  const obstacles = [
    ...(selected ? [onStage(selected, scale, CHROME_REACH)] : []),
    ...(gap ? [onStage(gap, scale, { top: GAP_REACH, side: GAP_REACH, bottom: GAP_REACH })] : []),
  ];
  const region = sectionBarRegion({ section, barHeight: size.height, inset: BAR_INSET, view, obstacles });
  const style = { left: region.left, top: region.top, width: region.right - region.left, height: region.bottom - region.top };
  return (
    <div className={dragging ? 'section-anchor dragging' : 'section-anchor'} data-testid="section-anchor" data-section={span.key} style={style}>
      <div ref={bar} className="section-bar-slot">{children}</div>
    </div>
  );
}
