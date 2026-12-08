/**
 * One block in a box of a given width: the row heights it allows (SPEC 6.5) and its width-only costs.
 * Undefined means the block cannot sit in a box of that width at all.
 */
import { ceilDiv, floorDiv, imageComfortCost, measureCost } from './cost';
import type { WidthFrame } from './frame';
import { linesAt, longestLinesAt, needAt, type Prepared, type PreparedComposite, type PreparedImage, type PreparedText } from './prepare';
import { charsPerLine } from './text';

export interface BoxFit {
  /** Smallest and largest row height the box allows, before baseline snapping. */
  lo: number;
  hi: number;
  /** Costs that depend on the width alone. */
  fixed: number;
  /** Text: the height its lines need (slack is measured from it). Image: 0. */
  need: number;
  width: number;
  image: PreparedImage | undefined;
}

export function textStyle(item: PreparedText | PreparedComposite, frame: WidthFrame): { size: number; lineHeight: number } {
  const { tier } = frame;
  if (item.kind !== 'heading') return { size: tier.textSize, lineHeight: tier.textLineHeight };
  return { size: tier.headingSizes[item.level - 1] ?? tier.textSize, lineHeight: tier.headingLineHeights[item.level - 1] ?? tier.textLineHeight };
}

function fitText(item: PreparedText, width: number, frame: WidthFrame): BoxFit | undefined {
  const { size, lineHeight } = textStyle(item, frame);
  const { lines, overflow } = linesAt(item, size, width);
  if (overflow) return undefined;
  const need = lines * lineHeight;
  const fixed = item.kind === 'text' ? measureCost(charsPerLine(item.text, size, width), lines) : 0;
  return { lo: need, hi: need + lineHeight, fixed, need, width, image: undefined };
}

function fitImage(item: PreparedImage, width: number, frame: WidthFrame): BoxFit | undefined {
  const { an, ad, tolerance: t } = item;
  const lo = ceilDiv(100 * ad * width, (100 + t) * an);
  const hi = Math.min(floorDiv(100 * ad * width, (100 - t) * an), frame.cap);
  if (lo > hi) return undefined;
  return { lo, hi, fixed: imageComfortCost(width, frame.contentWidth), need: 0, width, image: item };
}

/** A composite box (SPEC 2.5): like text, need to need + one line; it pays the image comfort cost and its longest text's measure cost. */
function fitComposite(item: PreparedComposite, width: number, frame: WidthFrame): BoxFit | undefined {
  const { size, lineHeight } = textStyle(item, frame);
  const need = needAt(item, size, lineHeight, width);
  if (need < 0) return undefined;
  let fixed = imageComfortCost(width, frame.contentWidth);
  const longest = item.longest;
  if (longest) {
    const measure = width - longest.inset * size;
    fixed += measureCost(charsPerLine(longest.text, size, measure), longestLinesAt(item, size, width));
  }
  return { lo: need, hi: need + lineHeight, fixed, need, width, image: undefined };
}

export function fitBox(item: Prepared, width: number, frame: WidthFrame): BoxFit | undefined {
  if (width < item.minWidth || width > item.maxWidth) return undefined;
  if (item.kind === 'image') return fitImage(item, width, frame);
  return item.kind === 'composite' ? fitComposite(item, width, frame) : fitText(item, width, frame);
}
