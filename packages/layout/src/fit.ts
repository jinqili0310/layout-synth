/**
 * One block in a box of a given width: the row heights it allows (SPEC 6.5) and its width-only costs.
 * Undefined means the block cannot sit in a box of that width at all.
 */
import { ceilDiv, floorDiv, imageComfortCost, measureCost } from './cost';
import type { WidthFrame } from './frame';
import { captionLinesAt, linesAt, longestLinesAt, needAt, type Prepared, type PreparedComposite, type PreparedImage, type PreparedText } from './prepare';
import { charsPerLine } from './text';

export interface BoxFit {
  /** Smallest and largest row height the box allows, before baseline snapping. */
  lo: number;
  hi: number;
  /** Costs that depend on the width alone. */
  fixed: number;
  /** Text: the height its lines need (slack is measured from it). Image: 0. */
  need: number;
  /** Image: its caption's height `c` (SPEC 3.4), so the picture is the top `height - caption`; 0 otherwise. */
  caption: number;
  /** The drawn width (SPEC 5.1): the box width, plus the margins an image bleeds into. */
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
  return { lo: need, hi: need + lineHeight, fixed, need, caption: 0, width, image: undefined };
}

/** Whether pictures may bleed and slant here (SPEC 2.8): only in tiers of 8 or more columns. */
export function composes(frame: WidthFrame): boolean {
  return frame.tier.columns >= 8;
}

/** The image's effective bleed in this frame (SPEC 2.8). */
export function bleeds(item: PreparedImage, frame: WidthFrame): boolean {
  return composes(frame) && (item.bleed ?? frame.composition === 'daring');
}

/** The image's effective slant in this frame (SPEC 2.8). */
export function slants(item: PreparedImage, frame: WidthFrame): boolean {
  return composes(frame) && (item.slant ?? frame.composition === 'daring');
}

/** The sides a box on columns col..col+span-1 touches (SPEC 5): bit 1 the first column, bit 2 the last. */
export function sidesOf(col: number, span: number, columns: number): number {
  return (col === 0 ? 1 : 0) | (col + span === columns ? 2 : 0);
}

/** The picture's band of heights (clip.crop, cap.image) on its drawn width, moved down by its caption (SPEC 3.4). */
function fitImage(item: PreparedImage, width: number, frame: WidthFrame, sides: number): BoxFit | undefined {
  const { an, ad, tolerance: t } = item;
  const { lines, overflow } = captionLinesAt(item, frame.tier.textSize, width);
  if (overflow) return undefined;
  const caption = lines * frame.tier.textLineHeight;
  const drawn = bleeds(item, frame) ? width + frame.tier.margin * ((sides & 1) + (sides >> 1)) : width;
  const lo = ceilDiv(100 * ad * drawn, (100 + t) * an);
  const hi = Math.min(floorDiv(100 * ad * drawn, (100 - t) * an), frame.cap);
  if (lo > hi) return undefined;
  return { lo: lo + caption, hi: hi + caption, fixed: imageComfortCost(width, frame.contentWidth), need: 0, caption, width: drawn, image: item };
}

/** A composite box (SPEC 2.5): like text, need to need + one line; it pays the image comfort cost and its longest text's measure cost. */
function fitComposite(item: PreparedComposite, width: number, frame: WidthFrame): BoxFit | undefined {
  const { size, lineHeight } = textStyle(item, frame);
  const need = needAt(item, size, lineHeight, width, { columns: frame.tier.columns, gutter: frame.tier.gutter });
  if (need < 0) return undefined;
  let fixed = imageComfortCost(width, frame.contentWidth);
  const longest = item.longest;
  if (longest) {
    const measure = width - longest.inset * size;
    fixed += measureCost(charsPerLine(longest.text, size, measure), longestLinesAt(item, size, width));
  }
  return { lo: need, hi: need + lineHeight, fixed, need, caption: 0, width, image: undefined };
}

/** The block in a box of `width`; `sides` (sidesOf) widens a bleeding image's drawn width. */
export function fitBox(item: Prepared, width: number, frame: WidthFrame, sides = 0): BoxFit | undefined {
  if (width < item.minWidth || width > item.maxWidth) return undefined;
  if (item.kind === 'image') return fitImage(item, width, frame, sides);
  return item.kind === 'composite' ? fitComposite(item, width, frame) : fitText(item, width, frame);
}
