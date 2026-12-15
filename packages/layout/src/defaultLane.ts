/** The `default.lane` rule (SPEC 3.7, 6.5): which lanes a row of one un-resized block may take. */
import { HINT_MIN_COLUMNS } from './cost';
import type { LaneName } from './data';
import { fitBox } from './fit';
import { boxWidth, type WidthFrame } from './frame';
import type { Prepared } from './prepare';

/** Whether the image fits alone in `lane` at this frame: a height in its band, snapped to the baseline (6.5). */
function fitsAlone(frame: WidthFrame, item: Prepared, lane: LaneName): boolean {
  const { first, last } = frame.tier.lanes[lane];
  const fit = fitBox(item, boxWidth(frame, first, last - first + 1), frame);
  if (!fit) return false;
  const b = frame.preset.baseline;
  return fit.lo + ((b - (fit.lo % b)) % b) <= fit.hi - (fit.hi % b);
}

/**
 * Whether a row of `count` boxes starting with `item` may be in `lane`. In a tier of 8 or more columns a row of
 * one block with no span hint is in the block's default lane; an image whose default is `wide` takes `text`
 * where it cannot fit alone in `wide`. Standing-alone kinds are placed by their own rule (3.3).
 */
export function laneAllowed(frame: WidthFrame, item: Prepared | undefined, count: number, lane: LaneName): boolean {
  if (count !== 1 || !item || item.alone || item.resized || frame.tier.columns < HINT_MIN_COLUMNS) return true;
  if (lane === item.lane) return true;
  return item.kind === 'image' && item.lane === 'wide' && lane === 'text' && !fitsAlone(frame, item, 'wide');
}
