/**
 * Where each box of a layout/2 goes at one viewport width (SPEC 5.1): x and width from the column edges, y from
 * the row heights and gaps. The renderer draws exactly these numbers; nothing about the content layout is left
 * to CSS.
 */
import { evaluateLayout, frameAt, presetFor, type Block, type Heuristic, type Layout, type WidthFrame } from '@layout-synth/layout';

export interface PlacedBox {
  id: string;
  kind: Block['kind'];
  x: number;
  y: number;
  width: number;
  height: number;
  /** Text and heading boxes only. */
  fontSize?: number;
  lineHeight?: number;
}

export interface Placement {
  w: number;
  frame: WidthFrame;
  boxes: PlacedBox[];
  /** Height of the laid-out content (top of the first row to the bottom of the last). */
  height: number;
  rows: number;
}

function lineHeightOf(block: Block | undefined, frame: WidthFrame): number | undefined {
  if (!block || block.kind === 'image') return undefined;
  if (block.kind !== 'heading') return frame.tier.textLineHeight;
  return frame.tier.headingLineHeights[block.level - 1] ?? frame.tier.textLineHeight;
}

export function placeLayout(layout: Layout, blocks: ReadonlyMap<string, Block>, heuristic: Heuristic, w: number): Placement {
  const frame = frameAt(presetFor(heuristic), w);
  const { rows } = evaluateLayout(layout, w);
  const boxes: PlacedBox[] = [];
  let y = 0;
  rows.forEach((row, r) => {
    const first = blocks.get(row.boxes[0].block);
    if (r > 0) y += first?.kind === 'heading' ? frame.tier.sectionGap : frame.tier.rowGap;
    for (const box of row.boxes) {
      const block = blocks.get(box.block);
      const x = frame.left[box.col] ?? 0;
      const right = frame.right[box.col + box.span - 1] ?? x;
      const placed: PlacedBox = { id: box.block, kind: block?.kind ?? 'text', x, y, width: right - x, height: row.height };
      const lineHeight = lineHeightOf(block, frame);
      if (box.fontSize !== undefined) placed.fontSize = box.fontSize;
      if (lineHeight !== undefined) placed.lineHeight = lineHeight;
      boxes.push(placed);
    }
    y += row.height;
  });
  return { w, frame, boxes, height: y, rows: rows.length };
}

/** The boxes that overlap the vertical range [top, bottom] (boxes are in top-to-bottom order). */
export function boxesInView(boxes: readonly PlacedBox[], top: number, bottom: number): PlacedBox[] {
  let lo = 0;
  let hi = boxes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const box = boxes[mid];
    if (box && box.y + box.height < top) lo = mid + 1;
    else hi = mid;
  }
  const out: PlacedBox[] = [];
  for (let i = lo; i < boxes.length; i++) {
    const box = boxes[i];
    if (!box || box.y > bottom) break;
    out.push(box);
  }
  return out;
}
