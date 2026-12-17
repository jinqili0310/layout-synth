/**
 * The width an arrangement preview (NavbarStyles.tsx, FooterStyles.tsx) is drawn at: its card's, measured, so the
 * preview fills the card at any panel width (R54, R55) instead of a fixed size that a narrow panel clips.
 */
import { useCallback, useRef, useState } from 'react';

/** Before the first measure: the card's width in the default 288 px panel. */
const FIRST = 230;

export function useThumbWidth(): [(el: HTMLElement | null) => void, number] {
  const [width, setWidth] = useState(FIRST);
  const observer = useRef<ResizeObserver | undefined>(undefined);
  const ref = useCallback((el: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = undefined;
    if (!el) return;
    const measure = () => {
      const w = Math.floor(el.clientWidth);
      if (w > 0) setWidth(w);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    observer.current = new ResizeObserver(measure);
    observer.current.observe(el);
  }, []);
  return [ref, width];
}
