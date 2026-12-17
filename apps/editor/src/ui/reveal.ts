/**
 * Scrolls `el` into view inside its own scrolling region only (`.side-scroll`), never its other ancestors:
 * `scrollIntoView` also scrolls overflow-hidden boxes such as the sidebar, which shifted the whole sidebar (R30).
 */
export function revealInScroller(el: Element | null | undefined): void {
  const box = el?.closest('.side-scroll');
  if (!el || !(box instanceof HTMLElement)) return;
  const r = el.getBoundingClientRect();
  const v = box.getBoundingClientRect();
  if (r.top < v.top) box.scrollTop -= v.top - r.top;
  else if (r.bottom > v.bottom) box.scrollTop += Math.min(r.bottom - v.bottom, r.top - v.top);
}
