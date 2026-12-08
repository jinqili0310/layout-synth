/** Layout output helpers: a one-width layout, and the canonical serialisation (SPEC 5.2 rule 5). */
import { frameRecord } from './frame';
import type { Box, FrameRange, Layout, Row } from './types.generated';
import { splitField } from './ratio';
import { solveAt } from './solver';

/** A layout/2 document covering w alone (other widths report coverage.width). */
export function layoutAt(page: unknown, w: number): Layout {
  const solution = solveAt(page, w);
  const rows = solution.rows.map((row): Row => canonicalRow({ from: w, to: w, lane: row.lane, split: splitField(row.split), height: [[w, row.height]], boxes: row.boxes }));
  return { format: 'layout/2', frames: [{ from: w, to: w, frame: frameRecord(solution.frame) }], rows };
}

function canonicalBox(box: Box): Box {
  const out: Box = { block: box.block, col: box.col, span: box.span };
  if (box.fontSize !== undefined) out.fontSize = box.fontSize;
  return out;
}

function canonicalFrame(range: FrameRange): FrameRange {
  const { columns, margin, gutter, rowGap, sectionGap, baseline } = range.frame;
  return { from: range.from, to: range.to, frame: { columns, margin, gutter, rowGap, sectionGap, baseline } };
}

function canonicalRow(row: Row): Row {
  const [first, ...rest] = row.boxes;
  const out: Row = { from: row.from, to: row.to, lane: row.lane, height: row.height, boxes: [canonicalBox(first), ...rest.map(canonicalBox)] };
  if (row.split !== undefined) {
    // split follows lane in SPEC 5.2 key order.
    const { height, boxes } = out;
    return { from: out.from, to: out.to, lane: out.lane, split: row.split, height, boxes };
  }
  return out;
}

/** JSON with keys in SPEC 5.2 order and no whitespace. */
export function serializeLayout(layout: Layout): string {
  const [first, ...rest] = layout.frames;
  return JSON.stringify({ format: layout.format, frames: [canonicalFrame(first), ...rest.map(canonicalFrame)], rows: layout.rows.map(canonicalRow) });
}
