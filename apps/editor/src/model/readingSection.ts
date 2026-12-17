/**
 * Which section the section bar names while the page scrolls: the one crossing a reading line a third of the
 * way down the canvas, held with a little hysteresis so the bar does not flicker at a boundary. The site's
 * shared top and footer are skipped (they are named only when selected), and at the very top or bottom of
 * the scroll the first or last section of the page itself is used.
 */
import { isSiteId } from './site';
import type { SectionSpan } from './sections';

/** The canvas viewport, in screen pixels of the scroll container. */
export interface ScrollView {
  top: number;
  height: number;
  /** The container's whole scroll height. */
  scrollHeight: number;
}

/** How the page sits in the scroll container: page px = (screen px - offset) / scale. */
export interface PageMapping {
  scale: number;
  offset: number;
}

/** Where the reading line sits: this fraction of the viewport down. */
export const READING_LINE = 1 / 3;
/** Screen pixels the reading line may pass a boundary before the bar leaves the section it names. */
export const HYSTERESIS = 24;
/** Screen pixels from either end of the scroll that count as the end. */
const EDGE = 2;

export function toPage(screen: number, map: PageMapping): number {
  return (screen - map.offset) / map.scale;
}

/**
 * The reading line in screen px. It sits a third down the view, but over the first third of a view of scroll it
 * slides in from the view's top edge, and over the last two thirds it slides down to the bottom edge, so a short
 * section near either end of the page still crosses it before the scroll runs out.
 */
export function readingLine(view: ScrollView): number {
  const base = view.height * READING_LINE;
  const rest = Math.max(0, view.scrollHeight - view.top - view.height);
  return view.top + Math.min(Math.max(0, view.top), base) + Math.max(0, view.height - base - rest);
}

/** Whether the page range [top, bottom) is at least partly inside the viewport. */
export function onScreen(top: number, bottom: number, view: ScrollView, map: PageMapping): boolean {
  return bottom > toPage(view.top, map) && top < toPage(view.top + view.height, map);
}

/** The section at the reading line, or `previous` while the line is within `HYSTERESIS` of it. */
export function readingSection(spans: readonly SectionSpan[], view: ScrollView, map: PageMapping, previous?: string): string | undefined {
  const own = spans.filter((span) => !isSiteId(span.key));
  const first = own[0];
  const last = own[own.length - 1];
  if (!first || !last) return undefined;
  if (view.top <= EDGE) return first.key;
  if (view.top + view.height >= view.scrollHeight - EDGE) return last.key;
  const line = toPage(readingLine(view), map);
  const held = own.find((span) => span.key === previous);
  const slack = HYSTERESIS / map.scale;
  if (held && line >= held.top - slack && line < held.top + held.height + slack) return held.key;
  if (line < first.top) return first.key;
  return own.find((span) => line >= span.top && line < span.top + span.height)?.key ?? last.key;
}
