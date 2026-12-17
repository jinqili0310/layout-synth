/** Canonical-form and well-formedness rules of SPEC 5 and 5.2, reported as layout.format. */
import type { Block, Box, Frame, FrameRange, Layout, Row, Violation } from '../types';

function fault(range: { from: number; to: number }, details: string, block?: string): Violation {
  return { code: 'layout.format', ...(block === undefined ? {} : { block }), from: range.from, to: range.to, details };
}

function stepProblem(row: Row): string | undefined {
  let prevW = Number.NEGATIVE_INFINITY;
  let prevH = Number.NaN;
  for (const [i, step] of row.height.entries()) {
    const [w, h] = step;
    if (w === undefined || h === undefined) return `height step ${i} is not a pair`;
    if (i === 0 && w !== row.from) return `first height step is at ${w}, not at the row's from ${row.from}`;
    if (i > 0 && w <= prevW) return `height step ${i} at ${w} does not increase`;
    if (i > 0 && w > row.to) return `height step ${i} at ${w} is past the row's to ${row.to}`;
    if (h === prevH) return `height steps ${i - 1} and ${i} repeat height ${h}`;
    prevW = w;
    prevH = h;
  }
  return undefined;
}

function boxProblem(box: Box, previous: Box | undefined, blocks: Map<string, Block>): string | undefined {
  if (previous && box.col <= previous.col) return `box ${box.block} at column ${box.col} does not follow column ${previous.col}`;
  const kind = blocks.get(box.block)?.kind;
  if (kind === 'image' && box.fontSize !== undefined) return `image box ${box.block} has a fontSize`;
  if (kind !== undefined && kind !== 'image' && box.fontSize === undefined) return `${kind} box ${box.block} has no fontSize`;
  return undefined;
}

function checkRow(row: Row, blocks: Map<string, Block>, out: Violation[]): void {
  const steps = stepProblem(row);
  if (steps !== undefined) out.push(fault(row, steps, row.boxes[0]?.block));
  let previous: Box | undefined;
  for (const box of row.boxes) {
    const problem = boxProblem(box, previous, blocks);
    if (problem !== undefined) out.push(fault(row, problem, box.block));
    previous = box;
  }
}

function sameFrame(a: Frame, b: Frame): boolean {
  return a.columns === b.columns && a.margin === b.margin && a.gutter === b.gutter
    && a.rowGap === b.rowGap && a.sectionGap === b.sectionGap && a.baseline === b.baseline;
}

/** True when two row instances hold the same row (SPEC 5.2 rule 3), whatever their widths and heights. */
export function sameRow(a: Row, b: Row): boolean {
  if (a.lane !== b.lane || a.split !== b.split || a.align !== b.align || a.boxes.length !== b.boxes.length) return false;
  return a.boxes.every((box, i) => {
    const other = b.boxes[i];
    return other !== undefined && box.block === other.block && box.col === other.col && box.span === other.span
      && box.fontSize === other.fontSize && box.bleed === other.bleed && box.slant === other.slant;
  });
}

function checkFrames(frames: FrameRange[], out: Violation[]): void {
  let previous: FrameRange | undefined;
  for (const range of frames) {
    if (previous && range.from < previous.from) out.push(fault(range, `frame from ${range.from} comes after a frame from ${previous.from}`));
    if (previous && sameFrame(previous.frame, range.frame)) {
      out.push(fault(range, `frame from ${range.from} has the same values as the frame before it and should be joined to it`));
    }
    previous = range;
  }
}

/** SPEC 5.2 rules 2 and 3 between two consecutive row instances. */
function orderProblem(a: Row, b: Row, position: Map<string, number>): string | undefined {
  const pa = position.get(a.boxes[0]?.block ?? '');
  const pb = position.get(b.boxes[0]?.block ?? '');
  if (pa === undefined || pb === undefined || pa < pb) return undefined;
  if (pa > pb) return `row from block position ${pb} comes after a row from position ${pa}`;
  if (a.to >= b.from) return `row from ${b.from} does not follow the row before it, which ends at ${a.to}, for the same first block`;
  if (a.to + 1 === b.from && sameRow(a, b)) return `row from ${b.from} is the same row as the one before it and should be joined to it`;
  return undefined;
}

export function checkFormat(layout: Layout, blocks: Map<string, Block>, order: string[]): Violation[] {
  const out: Violation[] = [];
  checkFrames(layout.frames, out);
  const position = new Map(order.map((id, i) => [id, i]));
  let previous: Row | undefined;
  for (const row of layout.rows) {
    const problem = previous && orderProblem(previous, row, position);
    if (problem !== undefined) out.push(fault(row, problem, row.boxes[0]?.block));
    checkRow(row, blocks, out);
    previous = row;
  }
  return out;
}
