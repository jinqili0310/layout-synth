/**
 * Single-width solve API (docs/layout/COST.md, "API"). A solver validates and measures the page once;
 * `at(w)` is then a pure function of the page and w.
 */
import { presetFor, type LaneName } from './data';
import { LayoutError } from './errors';
import { textStyle } from './fit';
import { frameAt, frameRecord, type WidthFrame } from './frame';
import { prepareBlocks, type Prepared } from './prepare';
import { evaluateRow, type RowChoice } from './row';
import { buildLayout } from './piecewise';
import { searchRows, type RowPlan } from './search';
import type { Box, Layout, LayoutPage, Piece, Row } from './types.generated';
import { requireValidPage } from './validate';

export interface SolvedRow {
  lane: LaneName;
  height: number;
  boxes: Row['boxes'];
  cost: number;
}

export interface WidthSolution {
  w: number;
  frame: WidthFrame;
  rows: SolvedRow[];
  /** Sum of the rows' costs. */
  cost: number;
}

export interface Solver {
  page: LayoutPage;
  at(w: number): WidthSolution;
  /** One row on a given lane and spans for blocks start..end-1, or undefined when infeasible. */
  rowAt(w: number, start: number, end: number, placement: { lane: LaneName; spans: readonly number[] }): RowChoice | undefined;
  /** The whole layout, 320 to 2560 px, in canonical form; equals at(w) at every width (COST.md section 5). */
  layout(): Layout;
}

function nonEmpty<T>(items: readonly T[], what: string): [T, ...T[]] {
  const [first, ...rest] = items;
  if (first === undefined) throw new LayoutError('layout.infeasible', `${what} is empty`);
  return [first, ...rest];
}

function boxesOf(plan: RowPlan, frame: WidthFrame, items: readonly Prepared[]): Row['boxes'] {
  let col = frame.tier.lanes[plan.choice.lane].first;
  const boxes = plan.choice.spans.map((span, j) => {
    const item = items[plan.start + j];
    const box: Box = { block: item?.id ?? '', col, span };
    if (item && item.kind !== 'image') box.fontSize = textStyle(item, frame).size;
    col += span;
    return box;
  });
  return nonEmpty(boxes, `row at block index ${plan.start}`);
}

export function createSolver(input: unknown): Solver {
  const page = requireValidPage(input);
  const preset = presetFor(page.heuristic);
  const items = prepareBlocks(page.blocks);
  const rowsAt = (frame: WidthFrame): SolvedRow[] => searchRows(frame, items).map((plan) => ({
    lane: plan.choice.lane, height: plan.choice.height, boxes: boxesOf(plan, frame, items), cost: plan.choice.cost,
  }));
  return {
    page,
    at(w) {
      const frame = frameAt(preset, w);
      const rows = rowsAt(frame);
      return { w, frame, rows, cost: rows.reduce((sum, row) => sum + row.cost, 0) };
    },
    layout() {
      return buildLayout({ frameAt: (w) => frameAt(preset, w), rowsAt });
    },
    rowAt(w, start, end, placement) {
      return evaluateRow({ frame: frameAt(preset, w), items, start, end }, placement.lane, placement.spans);
    },
  };
}

export function solveAt(page: unknown, w: number): WidthSolution {
  return createSolver(page).at(w);
}

/** A layout/1 document with one piece covering w alone (other widths report coverage.width). */
export function layoutAt(page: unknown, w: number): Layout {
  const solution = solveAt(page, w);
  const rows: Row[] = solution.rows.map((row) => ({ lane: row.lane, height: [[w, row.height]], boxes: row.boxes }));
  return { format: 'layout/1', pieces: [{ from: w, to: w, frame: frameRecord(solution.frame), rows }] };
}

function canonicalBox(box: Box): Box {
  const out: Box = { block: box.block, col: box.col, span: box.span };
  if (box.fontSize !== undefined) out.fontSize = box.fontSize;
  return out;
}

function canonicalPiece(piece: Piece): Piece {
  const { columns, margin, gutter, rowGap, sectionGap, baseline } = piece.frame;
  return {
    from: piece.from, to: piece.to, frame: { columns, margin, gutter, rowGap, sectionGap, baseline },
    rows: piece.rows.map((row): Row => {
      const [first, ...rest] = row.boxes;
      return { lane: row.lane, height: row.height, boxes: [canonicalBox(first), ...rest.map(canonicalBox)] };
    }),
  };
}

/** JSON with keys in SPEC 5.2 order and no whitespace. */
export function serializeLayout(layout: Layout): string {
  return JSON.stringify({ format: layout.format, pieces: layout.pieces.map(canonicalPiece) });
}
