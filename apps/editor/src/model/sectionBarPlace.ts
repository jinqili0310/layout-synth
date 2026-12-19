/**
 * Where the section bar may sit (R57): inside the section it acts on, at its top right. The bar is sticky inside the
 * region this returns, so it scrolls with the section and, once the section's top has left the view, stays at the
 * top of the part still on screen, never leaving the region. Selection chrome and a selected gap are kept clear: the
 * region is the free stretch of the section's right column (above or below them) that holds the view's top, else the
 * part of the section left of them. All rectangles are screen pixels on the canvas stage.
 */

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface BarPlaceInput {
  /** The section's stretch of the page. */
  section: Rect;
  /** The bar's height; zero before it is measured. Its width is not an input, so the region cannot flip with it. */
  barHeight: number;
  /** Space between the bar and the region's edges. */
  inset: number;
  /** The visible part of the stage, top to bottom. */
  view: { top: number; bottom: number };
  /** Chrome the bar must not cover. */
  obstacles: readonly Rect[];
}

const crosses = (a: Rect, b: Rect): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** The vertical stretches of [top, bottom] that no obstacle covers. */
function freeStretches(top: number, bottom: number, blocking: readonly Rect[]): Array<{ top: number; bottom: number }> {
  const out: Array<{ top: number; bottom: number }> = [];
  let at = top;
  for (const o of [...blocking].sort((a, b) => a.top - b.top)) {
    if (o.top > at) out.push({ top: at, bottom: Math.min(o.top, bottom) });
    at = Math.max(at, o.bottom);
  }
  if (at < bottom) out.push({ top: at, bottom });
  return out;
}

/** The bar's widest (its name at full length) and narrowest (its name cut short, the button's label hidden) widths. */
export const BAR_WIDE = 470;
export const BAR_NARROW = 220;

export function sectionBarRegion({ section, barHeight, inset, view, obstacles }: BarPlaceInput): Rect {
  const column: Rect = { ...section, left: section.right - BAR_WIDE - 2 * inset };
  const blocking = obstacles.filter((o) => crosses(o, column));
  if (blocking.length === 0) return section;
  const need = barHeight + 2 * inset;
  const fits = freeStretches(section.top, section.bottom, blocking).filter((s) => s.bottom - s.top >= need);
  const stretch = fits.find((s) => s.bottom - need >= view.top) ?? fits[fits.length - 1];
  if (stretch) return { ...section, ...stretch };
  const left = Math.min(...blocking.map((o) => o.left));
  if (left - section.left >= BAR_NARROW + 2 * inset) return { ...section, right: left };
  return section;
}

/** How far selection chrome reaches beyond its block (canvas.css): the tab above, the "+" buttons and handles. */
export const CHROME_REACH = { top: 30, side: 20, bottom: 20 } as const;
