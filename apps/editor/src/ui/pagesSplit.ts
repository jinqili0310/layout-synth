/**
 * The divider between the page list and "On this page" (R31). Its value is the page list region's largest height:
 * the region takes its content's height up to that, so it never shows space under the last page. The value is
 * clamped so each region keeps its heading and two rows, re-clamped when the sidebar resizes, and saved per browser.
 * Without a saved value the CSS default of R30 applies. Nothing but a drag, a key or a reset changes it.
 */
import { useCallback, useLayoutEffect, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';

export const PAGES_HEIGHT_KEY = 'layout-editor:pages-height';
/** Rows each region keeps at the clamps; an outline row is 28 px (panels.css). */
const MIN_ROWS = 2;
const OUTLINE_ROW = 28;
const PAGE_ROW = 30;

export interface SplitBounds {
  min: number;
  max: number;
  /** The page list region's height as drawn. */
  now: number;
}

function readStored(): number | undefined {
  try {
    const raw = Number(localStorage.getItem(PAGES_HEIGHT_KEY));
    return Number.isFinite(raw) && raw > 0 ? raw : undefined;
  } catch {
    return undefined;
  }
}

function writeStored(value: number | undefined): void {
  try {
    if (value === undefined) localStorage.removeItem(PAGES_HEIGHT_KEY);
    else localStorage.setItem(PAGES_HEIGHT_KEY, String(Math.round(value)));
  } catch {
    // Storage full or blocked: the height still holds for this visit.
  }
}

/** A region's padding plus its heading's height. */
function chrome(region: HTMLElement): number {
  const cs = getComputedStyle(region);
  const head = region.querySelector('.side-head')?.getBoundingClientRect().height ?? 0;
  return parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + head;
}

/** An element's height with its vertical margins (negative ones too). */
function outer(el: Element): number {
  const cs = getComputedStyle(el);
  return el.getBoundingClientRect().height + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom);
}

/** The bounds of the page list region from the sidebar as drawn, or undefined before it is. */
export function measureSplit(side: HTMLElement): SplitBounds | undefined {
  const pages = side.querySelector<HTMLElement>('.side-section.pages');
  const outline = side.querySelector<HTMLElement>('.side-section.outline');
  const list = pages?.querySelector<HTMLElement>('.side-scroll');
  if (!pages || !outline || !list) return undefined;
  const row = list.querySelector('li')?.getBoundingClientRect().height || PAGE_ROW;
  const content = chrome(pages) + list.scrollHeight;
  const min = Math.min(content, chrome(pages) + MIN_ROWS * row);
  let others = 0;
  for (const child of Array.from(side.children)) if (child !== pages && child !== outline) others += outer(child);
  const room = side.clientHeight - others - chrome(outline) - MIN_ROWS * OUTLINE_ROW;
  const max = Math.max(min, Math.min(content, room));
  return { min: Math.ceil(min), max: Math.floor(max), now: Math.round(pages.getBoundingClientRect().height) };
}

function clamp(value: number, bounds: SplitBounds | undefined): number {
  return bounds ? Math.min(bounds.max, Math.max(bounds.min, value)) : value;
}

const same = (a: SplitBounds | undefined, b: SplitBounds | undefined) => a?.min === b?.min && a?.max === b?.max && a?.now === b?.now;

export interface PagesSplit {
  /** The page list region's max-height, or undefined for the CSS default. */
  height: number | undefined;
  bounds: SplitBounds | undefined;
  onPointerDown(event: PointerEvent<HTMLElement>): void;
  onKeyDown(event: KeyboardEvent<HTMLElement>): void;
  reset(): void;
}

/** Follows a pointer drag from the divider; `live` while moving, `commit` on release. */
function startDrag(event: PointerEvent<HTMLElement>, bounds: SplitBounds, live: (v: number) => void, commit: (v: number) => void): void {
  event.preventDefault();
  const target = event.currentTarget;
  target.setPointerCapture(event.pointerId);
  const at = (e: globalThis.PointerEvent) => clamp(bounds.now + e.clientY - event.clientY, bounds);
  const move = (e: globalThis.PointerEvent) => live(at(e));
  const up = (e: globalThis.PointerEvent) => {
    commit(at(e));
    target.removeEventListener('pointermove', move);
    target.removeEventListener('pointerup', up);
    target.removeEventListener('pointercancel', up);
  };
  target.addEventListener('pointermove', move);
  target.addEventListener('pointerup', up);
  target.addEventListener('pointercancel', up);
}

/** The height a key asks for: arrows step a page row, Page keys three, Home and End go to the clamps; Enter resets (null). */
function keyTarget(key: string, bounds: SplitBounds): number | null | undefined {
  const moves: Readonly<Record<string, number | null>> = {
    ArrowDown: bounds.now + PAGE_ROW, ArrowUp: bounds.now - PAGE_ROW,
    PageDown: bounds.now + 3 * PAGE_ROW, PageUp: bounds.now - 3 * PAGE_ROW,
    Home: bounds.min, End: bounds.max, Enter: null,
  };
  return key in moves ? moves[key] : undefined;
}

function useBounds(sideRef: RefObject<HTMLElement | null>, deps: readonly unknown[]): SplitBounds | undefined {
  const [bounds, setBounds] = useState<SplitBounds>();
  const remeasure = useCallback(() => {
    const side = sideRef.current;
    const next = side ? measureSplit(side) : undefined;
    setBounds((prev) => (same(prev, next) ? prev : next));
  }, [sideRef]);
  useLayoutEffect(remeasure, [remeasure, ...deps]);
  useLayoutEffect(() => {
    const side = sideRef.current;
    if (!side || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(remeasure);
    observer.observe(side);
    for (const child of Array.from(side.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [sideRef, remeasure]);
  return bounds;
}

/** `pageCount` re-measures when pages are added or removed (the list's content height changes). */
export function usePagesSplit(sideRef: RefObject<HTMLElement | null>, pageCount: number): PagesSplit {
  const [stored, setStored] = useState(readStored);
  const bounds = useBounds(sideRef, [stored, pageCount]);
  const set = useCallback((value: number | undefined) => {
    setStored(value);
    writeStored(value);
  }, []);
  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button === 0 && bounds) startDrag(event, bounds, setStored, set);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const value = bounds ? keyTarget(event.key, bounds) : undefined;
    if (value === undefined || !bounds) return;
    event.preventDefault();
    set(value === null ? undefined : clamp(value, bounds));
  };
  const height = stored === undefined ? undefined : clamp(stored, bounds);
  return { height, bounds, onPointerDown, onKeyDown, reset: () => set(undefined) };
}
