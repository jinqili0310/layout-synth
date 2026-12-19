/**
 * Tooltips for editor chrome (R61): any element with `data-tip` shows its text after a short hover, or at once on
 * keyboard focus. The tip goes below the element, centred on it, and flips above it or slides sideways so it always
 * stays inside the window, which the browser's own `title` tooltips do not. Mounted once, next to the app.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const DELAY_MS = 450;
/** Space between the tip and its element, and between the tip and the window's edges. */
const GAP = 6;
const EDGE = 8;

interface Shown {
  text: string;
  at: DOMRect;
}

/** Where a tip of `w` × `h` goes for an element at `at`, inside a window of `width` × `height`. */
export function tipPlace(at: { left: number; top: number; right: number; bottom: number }, w: number, h: number, width: number, height: number): { left: number; top: number } {
  const left = Math.min(Math.max(EDGE, (at.left + at.right) / 2 - w / 2), Math.max(EDGE, width - EDGE - w));
  const below = at.bottom + GAP;
  const top = below + h <= height - EDGE ? below : Math.max(EDGE, at.top - GAP - h);
  return { left, top };
}

const tipOf = (target: EventTarget | null): HTMLElement | null => (target instanceof Element ? target.closest<HTMLElement>('[data-tip]') : null);

export function TipLayer() {
  const [shown, setShown] = useState<Shown | undefined>(undefined);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let timer = 0;
    const hide = (): void => {
      window.clearTimeout(timer);
      setShown(undefined);
    };
    const show = (el: HTMLElement, delay: number): void => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => el.isConnected && setShown({ text: el.dataset.tip ?? '', at: el.getBoundingClientRect() }), delay);
    };
    const over = (e: PointerEvent): void => {
      const el = tipOf(e.target);
      if (el) show(el, DELAY_MS);
      else hide();
    };
    const focus = (e: FocusEvent): void => {
      const el = tipOf(e.target);
      if (el && el.matches(':focus-visible')) show(el, 0);
    };
    document.addEventListener('pointerover', over);
    document.addEventListener('focusin', focus);
    document.addEventListener('focusout', hide);
    document.addEventListener('pointerdown', hide, true);
    document.addEventListener('scroll', hide, true);
    document.addEventListener('keydown', hide, true);
    return () => {
      hide();
      document.removeEventListener('pointerover', over);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('focusout', hide);
      document.removeEventListener('pointerdown', hide, true);
      document.removeEventListener('scroll', hide, true);
      document.removeEventListener('keydown', hide, true);
    };
  }, []);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !shown) return;
    const { left, top } = tipPlace(shown.at, el.offsetWidth, el.offsetHeight, window.innerWidth, window.innerHeight);
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.visibility = 'visible';
  }, [shown]);
  return shown ? <div ref={ref} role="tooltip" className="tip" data-testid="tip">{shown.text}</div> : null;
}
