/** Output decoration of rows and boxes (SPEC 5): a centred row's `align`, and image boxes' `bleed` and `slant`. */
import { bleeds, sidesOf, slants } from './fit';
import type { WidthFrame } from './frame';
import type { Prepared } from './prepare';
import type { Box, Row } from './types.generated';

const BLEED: readonly (Box['bleed'])[] = [undefined, 'left', 'right', 'both'];

/** The boxes with `bleed` and `slant` added to the image boxes that have them (SPEC 5), keys in SPEC 5.2 order. */
export function boxDecor(boxes: Row['boxes'], items: readonly Prepared[], frame: WidthFrame): Row['boxes'] {
  const last = boxes.length - 1;
  const decorate = (box: Box, j: number): Box => {
    const item = items[j];
    if (item?.kind !== 'image') return box;
    const bleed = bleeds(item, frame) ? BLEED[sidesOf(box.col, box.span, frame.tier.columns)] : undefined;
    const slant = !slants(item, frame) ? undefined : j > 0 ? 'left' : j < last ? 'right' : 'bottom';
    if (bleed === undefined && slant === undefined) return box;
    const out: Box = { ...box };
    if (bleed !== undefined) out.bleed = bleed;
    if (slant !== undefined) out.slant = slant;
    return out;
  };
  const [first, ...rest] = boxes;
  return [decorate(first, 0), ...rest.map((box, j) => decorate(box, j + 1))];
}

/** A row object with its keys in SPEC 5.2 order; `split` and `align` only when present. */
export function rowRecord(row: { from: number; to: number; lane: Row['lane']; split?: Row['split']; align?: boolean | Row['align']; height: Row['height']; boxes: Row['boxes'] }): Row {
  const { from, to, lane, height, boxes } = row;
  const split = row.split === undefined ? {} : { split: row.split };
  const align = row.align ? { align: 'centre' as const } : {};
  return { from, to, lane, ...split, ...align, height, boxes };
}
