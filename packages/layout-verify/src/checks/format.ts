/** Canonical-form and well-formedness rules of SPEC 5 and 5.2, reported as layout.format. */
import type { Block, Box, Frame, Layout, Piece, Row, Violation } from '../types';

function fault(piece: Piece, details: string, block?: string): Violation {
  return { code: 'layout.format', ...(block === undefined ? {} : { block }), from: piece.from, to: piece.to, details };
}

function stepProblem(piece: Piece, row: Row): string | undefined {
  let prevW = Number.NEGATIVE_INFINITY;
  let prevH = Number.NaN;
  for (const [i, step] of row.height.entries()) {
    const [w, h] = step;
    if (w === undefined || h === undefined) return `height step ${i} is not a pair`;
    if (i === 0 && w !== piece.from) return `first height step is at ${w}, not at the piece's from ${piece.from}`;
    if (i > 0 && w <= prevW) return `height step ${i} at ${w} does not increase`;
    if (i > 0 && w > piece.to) return `height step ${i} at ${w} is past the piece's to ${piece.to}`;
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
  if ((kind === 'text' || kind === 'heading') && box.fontSize === undefined) return `${kind} box ${box.block} has no fontSize`;
  return undefined;
}

function checkPiece(piece: Piece, blocks: Map<string, Block>, out: Violation[]): void {
  for (const row of piece.rows) {
    const steps = stepProblem(piece, row);
    if (steps !== undefined) out.push(fault(piece, steps, row.boxes[0]?.block));
    let previous: Box | undefined;
    for (const box of row.boxes) {
      const problem = boxProblem(box, previous, blocks);
      if (problem !== undefined) out.push(fault(piece, problem, box.block));
      previous = box;
    }
  }
}

function sameFrame(a: Frame, b: Frame): boolean {
  return a.columns === b.columns && a.margin === b.margin && a.gutter === b.gutter
    && a.rowGap === b.rowGap && a.sectionGap === b.sectionGap && a.baseline === b.baseline;
}

function sameBoxes(a: Box[], b: Box[]): boolean {
  return a.length === b.length && a.every((box, i) => {
    const other = b[i];
    return other !== undefined && box.block === other.block && box.col === other.col
      && box.span === other.span && box.fontSize === other.fontSize;
  });
}

/** True when two pieces differ in nothing but row heights (SPEC 5.2): they should be one piece. */
export function sameStructure(a: Piece, b: Piece): boolean {
  if (!sameFrame(a.frame, b.frame) || a.rows.length !== b.rows.length) return false;
  return a.rows.every((row, i) => {
    const other = b.rows[i];
    return other !== undefined && row.lane === other.lane && sameBoxes(row.boxes, other.boxes);
  });
}

export function checkFormat(layout: Layout, blocks: Map<string, Block>): Violation[] {
  const out: Violation[] = [];
  let previous: Piece | undefined;
  for (const piece of layout.pieces) {
    if (previous && piece.from < previous.from) out.push(fault(piece, `piece from ${piece.from} comes after a piece from ${previous.from}`));
    if (previous && previous.to + 1 === piece.from && sameStructure(previous, piece)) {
      out.push(fault(piece, `piece from ${piece.from} has the same structure as the piece before it and should be joined to it`));
    }
    checkPiece(piece, blocks, out);
    previous = piece;
  }
  return out;
}
