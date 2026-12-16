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
 * more than MOTION_MAX_BOXES boxes are drawn, when they jump.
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

export interface PreviewLayer {
  frame: PreviewFrame | undefined;
  show(frame: PreviewFrame | undefined): void;
  commit(): void;
  cancel(): void;
  /** From the newest `show` to its frame being drawn, in ms. */
  switchMs: number | undefined;
}

export const MOTION_MAX_BOXES = 400;
const MOTION_MS = 180;

export function usePreviewLayer(placement: Placement | undefined): PreviewLayer {
  const [state, setState] = useState<{ frame: PreviewFrame | undefined; held: Placement | undefined }>({ frame: undefined, held: undefined });
  const [switchMs, setSwitchMs] = useState<number | undefined>();
  const wanted = useRef<{ frame: PreviewFrame | undefined; at: number } | undefined>(undefined);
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

  const show = useCallback((frame: PreviewFrame | undefined): void => {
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

function rectsOf(root: HTMLElement): Map<string, Rect> {
  const out = new Map<string, Rect>();
  for (const el of root.querySelectorAll<HTMLElement>('.lp-box[data-block]')) {
    if (el.dataset.block) out.set(el.dataset.block, { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
  }
  return out;
}

/** Slides every box from its rect in the last drawn layout to its rect now; called whenever `key` changes. */
export function useBoxMotion(root: RefObject<HTMLElement | null>, key: string | undefined): void {
  const last = useRef<Map<string, Rect>>(new Map());
  const first = useRef(true);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const before = last.current;
    const now = rectsOf(el);
    last.current = now;
    if (first.current || now.size > MOTION_MAX_BOXES || reduced()) {
      first.current = false;
      return;
    }
    const moving: HTMLElement[] = [];
    for (const box of el.querySelectorAll<HTMLElement>('.lp-box[data-block]')) {
      const from = box.dataset.block ? before.get(box.dataset.block) : undefined;
      const to = box.dataset.block ? now.get(box.dataset.block) : undefined;
      if (!from || !to || (from.x === to.x && from.y === to.y && from.w === to.w && from.h === to.h)) continue;
      box.style.transition = 'none';
      box.style.transformOrigin = '0 0';
      box.style.transform = `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${from.w / (to.w || 1)}, ${from.h / (to.h || 1)})`;
      moving.push(box);
    }
    if (moving.length === 0) return;
    const id = requestAnimationFrame(() => {
      for (const box of moving) {
        box.style.transition = `transform ${MOTION_MS}ms cubic-bezier(0.2, 0, 0, 1)`;
        box.style.transform = '';
      }
    });
    const done = setTimeout(() => moving.forEach((box) => { box.style.transition = ''; box.style.transformOrigin = ''; }), MOTION_MS + 50);
    return () => {
      cancelAnimationFrame(id);
      clearTimeout(done);
      moving.forEach((box) => { box.style.transition = ''; box.style.transform = ''; box.style.transformOrigin = ''; });
    };
  }, [root, key]);
}
