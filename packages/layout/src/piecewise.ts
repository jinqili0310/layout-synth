/**
 * Pieces across widths (SPEC 5, docs/layout/COST.md section 5): the per-width optimum at every width from
 * 320 to 2560, merged into canonical pieces. Widths whose search inputs are identical (searchKey) share one
 * search, which is what makes a full solve fast above the content-width cap.
 */
import { MAX_WIDTH, MIN_WIDTH } from './data';
import { LayoutError } from './errors';
import { frameRecord, searchKey, type WidthFrame } from './frame';
import type { Box, Frame, Layout, Piece, Row } from './types.generated';

/** The structure and heights the search chose at one width. */
export interface ChosenRow {
  lane: Row['lane'];
  height: number;
  boxes: Row['boxes'];
}

export interface PiecewiseSource {
  frameAt(w: number): WidthFrame;
  rowsAt(frame: WidthFrame): readonly ChosenRow[];
}

function sameBox(a: Box, b: Box | undefined): boolean {
  return b !== undefined && a.block === b.block && a.col === b.col && a.span === b.span && a.fontSize === b.fontSize;
}

function sameFrame(a: Frame, b: Frame): boolean {
  return a.columns === b.columns && a.margin === b.margin && a.gutter === b.gutter && a.rowGap === b.rowGap
    && a.sectionGap === b.sectionGap && a.baseline === b.baseline;
}

/** Same rows, lanes and boxes (SPEC 5.2: the pieces could be joined); heights are not compared. */
function sameStructure(rows: readonly Row[], chosen: readonly ChosenRow[]): boolean {
  if (rows.length !== chosen.length) return false;
  return rows.every((row, r) => {
    const other = chosen[r];
    return other !== undefined && row.lane === other.lane && row.boxes.length === other.boxes.length
      && row.boxes.every((box, j) => sameBox(box, other.boxes[j]));
  });
}

function lastHeight(row: Row): number {
  return row.height[row.height.length - 1]?.[1] ?? Number.NaN;
}

/** Extends the piece to w with the chosen heights, adding a step only where a height changes. */
function extend(piece: Piece, chosen: readonly ChosenRow[], w: number): void {
  piece.to = w;
  piece.rows.forEach((row, r) => {
    const height = chosen[r]?.height ?? Number.NaN;
    if (height !== lastHeight(row)) row.height.push([w, height]);
  });
}

function open(frame: Frame, chosen: readonly ChosenRow[], w: number): Piece {
  const rows = chosen.map((row): Row => ({ lane: row.lane, height: [[w, row.height]], boxes: row.boxes }));
  return { from: w, to: w, frame, rows };
}

/** A layout/1 document in canonical form (SPEC 5.2) covering every width from 320 to 2560. */
export function buildLayout(source: PiecewiseSource): Layout {
  const pieces: Piece[] = [];
  let current: Piece | undefined;
  let previousKey = '';
  let previousRows: readonly ChosenRow[] = [];
  for (let w = MIN_WIDTH; w <= MAX_WIDTH; w++) {
    const frame = source.frameAt(w);
    const key = searchKey(frame);
    const chosen = key === previousKey ? previousRows : source.rowsAt(frame);
    previousKey = key;
    previousRows = chosen;
    const record = frameRecord(frame);
    if (current && sameFrame(current.frame, record) && sameStructure(current.rows, chosen)) {
      extend(current, chosen, w);
    } else {
      current = open(record, chosen, w);
      pieces.push(current);
    }
  }
  const [first, ...rest] = pieces;
  if (!first) throw new LayoutError('layout.data', 'the width range is empty');
  return { format: 'layout/1', pieces: [first, ...rest] };
}

/** The rows of a layout at width w, each with its height at w (SPEC 5): what a renderer draws. */
export function evaluateLayout(layout: Layout, w: number): { piece: Piece; rows: ChosenRow[] } {
  const piece = layout.pieces.find((p) => p.from <= w && w <= p.to);
  if (!piece) throw new LayoutError('layout.invalid-width', `no piece of the layout covers width ${w}`);
  const rows = piece.rows.map((row): ChosenRow => {
    let height = Number.NaN;
    for (const [from, h] of row.height) if (from <= w) height = h;
    return { lane: row.lane, height, boxes: row.boxes };
  });
  return { piece, rows };
}
