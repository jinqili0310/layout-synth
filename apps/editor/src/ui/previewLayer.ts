/**
 * The transient preview layer: a candidate layout drawn on the canvas in place of the page, to be committed or
 * cancelled. "Try another layout" shows the layout under the pointer or the focused option with it; the live drag
 * can show the page a drop would give the same way. Nothing here touches the document: a frame is only drawn.
 *
 * - `show(frame)` asks for a frame (undefined for the page itself). Requests are coalesced to one per animation
 *   frame, and only the newest is drawn, so a request the pointer has already left is never rendered.
 * - `commit()` keeps the frame on screen until the editor's own placement next changes, which is the committed
 *   page solved, so a commit does not flicker back to the old page first.
 * - `cancel()` drops the frame at once: the canvas draws the page again.
 *
 * `useBoxMotion` animates the canvas's boxes between two drawn layouts with transforms only (the boxes are drawn
 * at their solved positions at once, then slide from where they were), unless the user prefers reduced motion or
 * more than MOTION_MAX_BOXES boxes are drawn, when they jump. Going back to the page itself is at once.
 *
 * Users: the "Try another layout" picker (useLayoutPicker.ts) and the live drag (useLiveDrag.ts), whose frames
 * extend PreviewFrame with their section bands and tones.
 */
import type { Block } from '@layout-synth/layout';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { Placement } from '../model/geometry';

export interface PreviewFrame {
  /** What the frame shows, e.g. the option's key; a new key is a new frame. */
  key: string;
  placement: Placement;
  blocks: ReadonlyMap<string, Block>;
  /** The verifier's violations for this layout, when it has been checked. */
  violations?: number;
}

export interface PreviewLayer<F extends PreviewFrame = PreviewFrame> {
  frame: F | undefined;
  show(frame: F | undefined): void;
  commit(): void;
  cancel(): void;
  /** From the newest `show` to its frame being drawn, in ms. */
  switchMs: number | undefined;
}

export const MOTION_MAX_BOXES = 400;
const MOTION_MS = 180;

export function usePreviewLayer<F extends PreviewFrame = PreviewFrame>(placement: Placement | undefined): PreviewLayer<F> {
  const [state, setState] = useState<{ frame: F | undefined; held: Placement | undefined }>({ frame: undefined, held: undefined });
  const [switchMs, setSwitchMs] = useState<number | undefined>();
  const wanted = useRef<{ frame: F | undefined; at: number } | undefined>(undefined);
  const raf = useRef(0);
  const asked = useRef(0);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  useEffect(() => {
    if (state.held && placement !== state.held) setState({ frame: undefined, held: undefined });
  }, [placement, state.held]);
  useLayoutEffect(() => {
    if (asked.current) setSwitchMs(performance.now() - asked.current);
    asked.current = 0;
  }, [state.frame]);

  const show = useCallback((frame: F | undefined): void => {
    wanted.current = { frame, at: performance.now() };
    if (raf.current) return;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      const next = wanted.current;
      wanted.current = undefined;
      if (!next) return;
      setState((s) => {
        if (s.held || s.frame?.key === next.frame?.key) return s;
        asked.current = next.at;
        return { frame: next.frame, held: undefined };
      });
    });
  }, []);
  const commit = useCallback((): void => {
    const pending = wanted.current;
    wanted.current = undefined;
    setState((s) => {
      const frame = pending ? pending.frame : s.frame;
      return frame ? { frame, held: placement } : { frame: undefined, held: undefined };
    });
  }, [placement]);
  const cancel = useCallback((): void => {
    wanted.current = undefined;
    setState({ frame: undefined, held: undefined });
  }, []);
  return { frame: state.frame, show, commit, cancel, switchMs };
}

interface Rect { x: number; y: number; w: number; h: number }

const reduced = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A box's solved rect, from its own inline style (no layout is read); its offsets only when the style has none. */
function rectOf(el: HTMLElement): Rect {
  const { left, top, width, height } = el.style;
  const r = { x: parseFloat(left), y: parseFloat(top), w: parseFloat(width), h: parseFloat(height) };
  return Number.isFinite(r.x + r.y + r.w + r.h) ? r : { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
}

function rectsOf(boxes: readonly HTMLElement[]): Map<string, Rect> {
  const out = new Map<string, Rect>();
  for (const el of boxes) if (el.dataset.block) out.set(el.dataset.block, rectOf(el));
  return out;
}

function settle(boxes: readonly HTMLElement[]): void {
  for (const box of boxes) {
    if (!box.style.transform && !box.style.transition) continue;
    box.style.transition = '';
    box.style.transform = '';
    box.style.transformOrigin = '';
  }
}

/** Puts every box that moved back where it was, by a transform; the boxes to slide. */
function invert(boxes: readonly HTMLElement[], before: Map<string, Rect>, now: Map<string, Rect>): HTMLElement[] {
  const moving: HTMLElement[] = [];
  for (const box of boxes) {
    const from = before.get(box.dataset.block ?? '');
    const to = now.get(box.dataset.block ?? '');
    if (!from || !to || (from.x === to.x && from.y === to.y && from.w === to.w && from.h === to.h)) continue;
    box.style.transition = 'none';
    box.style.transformOrigin = '0 0';
    box.style.transform = `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.w / (to.w || 1)}, ${from.h / (to.h || 1)})`;
    moving.push(box);
  }
  return moving;
}

/**
 * Slides every box from its rect in the last drawn layout to its rect now, whenever `key` (what is drawn: a frame's
 * key, or undefined for the page itself) changes. The rects are read after every render, so a preview starts from
 * the page as it is now, edits included. Back to the page (a cancel) is at once: Escape restores the page as it
 * was, and a box still sliding would be pressed where it is not.
 */
export function useBoxMotion(root: RefObject<HTMLElement | null>, key: string | undefined): void {
  const last = useRef<{ key: string | undefined; rects: Map<string, Rect> } | undefined>(undefined);
  const timers = useRef({ raf: 0, done: 0 });
  useEffect(() => () => {
    cancelAnimationFrame(timers.current.raf);
    clearTimeout(timers.current.done);
  }, []);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const boxes = Array.from(el.querySelectorAll<HTMLElement>('.lp-box[data-block]'));
    const now = rectsOf(boxes);
    const before = last.current;
    last.current = { key, rects: now };
    if (!before || before.key === key) return;
    cancelAnimationFrame(timers.current.raf);
    clearTimeout(timers.current.done);
    settle(boxes);
    if (key === undefined || now.size > MOTION_MAX_BOXES || reduced()) return;
    const moving = invert(boxes, before.rects, now);
    if (moving.length === 0) return;
    timers.current.raf = requestAnimationFrame(() => {
      for (const box of moving) {
        box.style.transition = `transform ${MOTION_MS}ms cubic-bezier(0.2, 0, 0, 1)`;
        box.style.transform = '';
      }
    });
    timers.current.done = window.setTimeout(() => settle(moving), MOTION_MS + 50);
  });
}
