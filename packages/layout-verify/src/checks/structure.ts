/**
 * Rules that depend only on a piece's structure, not on the width inside it (SPEC 6.2 to 6.4):
 * coverage.blocks, align.column, overlap, fill.lane, heading.row and snap.font.
 */
import type { Tier } from '../data';
import type { Block, Piece, Row, ViolationCode } from '../types';

export interface Finding {
  code: ViolationCode;
  block?: string;
  details: string;
}

export interface PieceFacts {
  /** coverage.blocks findings: reported at every width the piece owns. */
  coverage: Finding[];
  /** Structural findings: reported at the widths where the piece's frame is right. */
  structure: Finding[];
  /** Rows whose boxes all sit inside the grid; only these get per-width checks. */
  rowOk: boolean[];
}

function finding(code: ViolationCode, block: string | undefined, details: string): Finding {
  return { code, ...(block === undefined ? {} : { block }), details };
}

function checkOrder(piece: Piece, order: string[]): Finding[] {
  const placed = piece.rows.flatMap((row) => row.boxes.map((box) => box.block));
  const length = Math.max(placed.length, order.length);
  for (let i = 0; i < length; i++) {
    const expected = order[i];
    const actual = placed[i];
    if (expected === actual) continue;
    const details = `position ${i}: expected ${expected ?? 'no more blocks'}, found ${actual ?? 'no box'}`;
    return [finding('coverage.blocks', expected ?? actual, details)];
  }
  return [];
}

/** Font size SPEC 3.4 assigns a block, or undefined for images. */
export function expectedFontSize(block: Block, tier: Tier): number | undefined {
  if (block.kind === 'text') return tier.textSize;
  if (block.kind === 'heading') return tier.headingSizes[block.level - 1];
  return undefined;
}

function checkColumns(row: Row, n: number, out: Finding[]): boolean {
  let ok = true;
  for (const box of row.boxes) {
    if (box.span < 1 || box.col < 0 || box.col + box.span > n) {
      out.push(finding('align.column', box.block, `columns ${box.col}..${box.col + box.span - 1} are not inside the ${n}-column grid`));
      ok = false;
    }
  }
  return ok;
}

function checkFill(row: Row, tier: Tier, out: Finding[]): void {
  const lane = tier.lanes[row.lane];
  let previousEnd = -1;
  let covered = 0;
  for (const box of row.boxes) {
    if (previousEnd > box.col) out.push(finding('overlap', box.block, `column ${box.col} is already taken in its row`));
    previousEnd = Math.max(previousEnd, box.col + box.span);
    if (box.col < lane.first || box.col + box.span - 1 > lane.last) {
      out.push(finding('fill.lane', box.block, `columns ${box.col}..${box.col + box.span - 1} leave the ${row.lane} lane ${lane.first}..${lane.last}`));
    }
  }
  const columns = new Set(row.boxes.flatMap((box) => Array.from({ length: box.span }, (_, i) => box.col + i)));
  for (let c = lane.first; c <= lane.last; c++) if (columns.has(c)) covered++;
  if (covered < lane.last - lane.first + 1) {
    out.push(finding('fill.lane', row.boxes[0]?.block, `the row covers ${covered} of the ${lane.last - lane.first + 1} columns of its ${row.lane} lane`));
  }
}

function checkKinds(row: Row, tier: Tier, blocks: Map<string, Block>, out: Finding[]): void {
  for (const box of row.boxes) {
    const block = blocks.get(box.block);
    if (!block) continue;
    if (block.kind === 'heading' && (row.boxes.length > 1 || row.lane !== 'full')) {
      out.push(finding('heading.row', box.block, `heading shares its row or is in the ${row.lane} lane`));
    }
    const expected = expectedFontSize(block, tier);
    if (expected !== undefined && box.fontSize !== expected) {
      out.push(finding('snap.font', box.block, `fontSize ${box.fontSize ?? 'none'}, expected ${expected}`));
    }
  }
}

export function pieceFacts(piece: Piece, tier: Tier, blocks: Map<string, Block>, order: string[]): PieceFacts {
  const structure: Finding[] = [];
  const rowOk = piece.rows.map((row) => {
    const ok = checkColumns(row, tier.columns, structure);
    if (ok) checkFill(row, tier, structure);
    checkKinds(row, tier, blocks, structure);
    return ok;
  });
  return { coverage: checkOrder(piece, order), structure, rowOk };
}
