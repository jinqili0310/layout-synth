/** The Block tab's plain-language readout of where the layout put a block at the current width. */
import type { Placement } from './geometry';

/** How many of the frame's columns a box covers: columns whose middle lies inside it. */
function columnsOf(placement: Placement, x: number, width: number): number {
  const { left, right } = placement.frame;
  let n = 0;
  for (let i = 0; i < left.length; i += 1) {
    const middle = ((left[i] ?? 0) + (right[i] ?? 0)) / 2;
    if (middle >= x && middle < x + width) n += 1;
  }
  return n;
}

/** "At 1280 px: 412 px wide, 4 of 12 columns", or undefined when the block is not on the page. */
export function geometryReadout(placement: Placement | undefined, id: string): string | undefined {
  const box = placement?.boxes.find((b) => b.id === id);
  if (placement === undefined || box === undefined) return undefined;
  const columns = placement.frame.left.length;
  const n = columnsOf(placement, box.x, box.width);
  const span = n >= columns ? `the full width (${columns} columns)` : `${n} of ${columns} column${columns === 1 ? '' : 's'}`;
  return `At ${placement.w} px: ${box.width} px wide, ${box.height} px tall, ${span}`;
}
