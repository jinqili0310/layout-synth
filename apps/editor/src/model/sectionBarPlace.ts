/**
 * Where the section bar sits (R57, R61; docs/editor/sections.md "Where the bar sits"). The bar is editor chrome: it
 * never covers a block or other chrome (the selection outline and label, its buttons, a selected gap, the menu bar's
 * editor). In order of preference it sits
 *   1. inside the section, at its top right corner;
 *   2. just above the section's top edge, right-aligned (beside the selection label when the section's first block is
 *      selected);
 *   3. just below the section's bottom edge, when that shows;
 *   4. beside the page, at the section's top, when the canvas has room to the page's right (a zoomed-out page);
 *   5. folded into a rail (its colours and button stacked, its name as a tooltip) in the canvas's margin to the page's
 *      right, at the first free place from the section's top down, which the page fitted to the canvas always has;
 *   6. else at the free place along the page's right edge nearest the section's top (there is always one, at worst
 *      past the page's end).
 * Once the section's top has scrolled away, the same order applies to the part of it that shows (never above the view;
 * not below the section, which is far off), and inside or beside the page the bar is sticky to the section's bottom,
 * so it stays at the top of what shows of the section between scroll frames (R57). When nothing by what shows is
 * free, the bar keeps its place by the section's top. The result is the region the bar is laid out in; the bar keeps `inset` from its edges
 * and sits at its top right (top left beside the page). All rectangles are screen pixels on the canvas stage.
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
  /** The bar's height laid out in a row (zero: BAR_HEIGHT); not its folded height, so the place cannot flip with it,
   * nor with its width, which is not an input. */
  barHeight: number;
  /** Space between the bar and its region's edges. */
  inset: number;
  /** The visible part of the stage, top to bottom. */
  view: { top: number; bottom: number };
  /** The highest the bar may go (the top of the canvas's gutter) and the canvas's visible left and right edges. */
  bounds: { top: number; left: number; right: number };
  /** Blocks and chrome the bar must not cover. */
  obstacles: readonly Rect[];
}

export type BarWhere = 'inside' | 'above' | 'below' | 'beside' | 'rail' | 'nearest';

export interface BarPlace {
  where: BarWhere;
  region: Rect;
}

/** The bar's widest (its name at full length) and narrowest (its name cut short, the button's label hidden) widths. */
export const BAR_WIDE = 470;
export const BAR_NARROW = 220;
/** The bar's height laid out in a row (canvas.css `.section-bar`). */
export const BAR_HEIGHT = 36;
/** Space between the bar and a section's edge when it sits outside the section, and around anything it keeps clear of. */
export const BAR_GAP = 6;
export const BAR_CLEAR = 4;
/** The folded bar's width and height (canvas.css `[data-where='rail']`), and its space from the page's right edge. */
export const RAIL_WIDTH = 28;
export const RAIL_HEIGHT = 150;
export const RAIL_GAP = 2;

/** The rail's top: the first place from `top` down, above the section's bottom, where its column is clear. */
function railTop(input: BarPlaceInput, top: number): number | undefined {
  const { section, bounds, obstacles } = input;
  const left = section.right + RAIL_GAP;
  if (bounds.right - left < RAIL_WIDTH + RAIL_GAP) return undefined;
  const column = obstacles.filter((o) => o.right + BAR_CLEAR > left && o.left - BAR_CLEAR < left + RAIL_WIDTH).sort((a, b) => a.top - b.top);
  let at = top;
  for (const o of column) if (o.top < at + RAIL_HEIGHT + BAR_CLEAR && o.bottom + BAR_CLEAR > at) at = o.bottom + BAR_CLEAR;
  return at < section.bottom ? at : undefined;
}

/**
 * The region's left edge for a bar spanning `top`..`bottom` at the right of `left`..`right`, clear of every obstacle;
 * undefined when less than the narrowest bar is free.
 */
function freeLeft(top: number, bottom: number, left: number, right: number, inset: number, obstacles: readonly Rect[]): number | undefined {
  const wide = right - 2 * inset - BAR_WIDE;
  let at = left;
  for (const o of obstacles) {
    if (o.top >= bottom + BAR_CLEAR || o.bottom <= top - BAR_CLEAR || o.left >= right || o.right + BAR_CLEAR <= wide + inset) continue;
    at = Math.max(at, o.right + BAR_CLEAR - inset);
  }
  return right - at >= BAR_NARROW + 2 * inset ? at : undefined;
}

/** How far left the bar may reach: the section's left edge, or past it into the canvas when the section is too narrow. */
const reach = ({ section, inset, bounds }: BarPlaceInput): number => Math.max(bounds.left, Math.min(section.left, section.right - 2 * inset - BAR_NARROW));

/** The free place along the section's right edge whose top is nearest the section's. */
function nearest(input: BarPlaceInput, height: number): Rect {
  const { section, inset, bounds, obstacles } = input;
  const column = obstacles.filter((o) => o.right > section.right - 2 * inset - BAR_NARROW - BAR_CLEAR && o.left < section.right);
  const tops = [section.top + inset, bounds.top, ...column.flatMap((o) => [o.bottom + BAR_CLEAR, o.top - BAR_CLEAR - height])]
    .filter((t) => t >= bounds.top)
    .sort((a, b) => Math.abs(a - section.top) - Math.abs(b - section.top));
  for (const top of tops) {
    const left = freeLeft(top, top + height, reach(input), section.right, inset, obstacles);
    if (left !== undefined) return { left, right: section.right, top: top - inset, bottom: top + height + inset };
  }
  const end = Math.max(section.bottom, ...obstacles.map((o) => o.bottom)) + BAR_CLEAR;
  return { left: reach(input), right: section.right, top: end - inset, bottom: end + height + inset };
}

function rail(input: BarPlaceInput, from: number, sticky: (top: number) => number): BarPlace | undefined {
  const top = railTop(input, from);
  if (top === undefined) return undefined;
  const left = input.section.right + RAIL_GAP;
  return { where: 'rail', region: { left, right: left + RAIL_WIDTH, top: top - input.inset, bottom: Math.max(sticky(top), top + RAIL_HEIGHT + input.inset) } };
}

/** The bar's place for a section whose top shows: inside, above, below, beside the page, else the nearest free place. */
function placeShown(input: BarPlaceInput, height: number, sticky: (top: number) => number): BarPlace {
  const { section, inset, bounds, obstacles } = input;
  const from = reach(input);
  const at = (where: BarWhere, top: number, left: number | undefined, right = section.right): BarPlace | undefined =>
    left === undefined ? undefined : { where, region: { left, right, top: top - inset, bottom: where === 'inside' || where === 'beside' ? sticky(top) : top + height + inset } };
  const fits = (top: number): number | undefined => freeLeft(top, top + height, from, section.right, inset, obstacles);
  const inside = section.top + inset;
  // Just above the section's top edge, or above its first blocks where they start higher than it.
  const firsts = obstacles.filter((o) => o.top < section.top + height && o.bottom > section.top).map((o) => o.top - BAR_CLEAR - height);
  const above = [section.top - BAR_GAP - height, ...firsts.sort((a, b) => b - a)].filter((t) => t >= bounds.top)
    .map((t) => at('above', t, fits(t))).find((p) => p !== undefined);
  const besideLeft = section.right + BAR_GAP - inset;
  const beside = bounds.right - besideLeft >= BAR_NARROW + 2 * inset && !obstacles.some((o) => o.right + BAR_CLEAR > besideLeft + inset && o.top < section.top + height + BAR_CLEAR && o.bottom + BAR_CLEAR > section.top)
    ? besideLeft : undefined;
  // Below only while that place shows: not once the section's top has scrolled away, nor past the view's bottom.
  const below = section.top > bounds.top && section.bottom + BAR_GAP + height <= input.view.bottom;
  return (inside + height + inset <= section.bottom ? at('inside', inside, fits(inside)) : undefined)
    ?? above
    ?? (below ? at('below', section.bottom + BAR_GAP, fits(section.bottom + BAR_GAP)) : undefined)
    ?? at('beside', Math.max(section.top, bounds.top), beside, bounds.right)
    ?? rail(input, Math.max(section.top, bounds.top), sticky)
    ?? { where: 'nearest', region: nearest(input, height) };
}

export function sectionBarPlace(input: BarPlaceInput): BarPlace {
  const { section, view, bounds } = input;
  const height = input.barHeight > 0 ? input.barHeight : BAR_HEIGHT;
  const sticky = (top: number): number => Math.max(section.bottom, top + height + input.inset);
  if (section.top >= view.top || section.bottom <= view.top) return placeShown(input, height, sticky);
  // The section's top has scrolled away: the bar goes by what shows of it, never above the view; if nothing by it is
  // free, it keeps its place by the section's top and scrolls away with it.
  const shown = placeShown({ ...input, section: { ...section, top: view.top }, bounds: { ...bounds, top: Math.max(bounds.top, view.top) } }, height, sticky);
  return shown.region.top + input.inset < section.bottom ? shown : placeShown(input, height, sticky);
}
