/**
 * Rules that depend only on the rows present at a width and their structure, not on the width itself
 * (SPEC 6.2 to 6.4): coverage.blocks, align.column, overlap, fill.lane, heading.row, alone.row, default.lane, snap.font, ratio.split,
 * align.firstBaseline, align.centre, image.bleed and image.slant.
 */
import type { Tier } from '../data';
import type { Block, Composition, Row, ViolationCode } from '../types';
import { checkCentre, checkPictures } from './composition';
import { checkDefaultLane } from './defaults';
import { checkBaselines, checkSplit } from './ratio';

export interface Finding {
  code: ViolationCode;
  block?: string;
  details: string;
}

export interface RowFacts {
  /** Structural findings: reported at the widths where the row exists and the frame is right. */
  structure: Finding[];
  /** True when the row's boxes all sit inside the grid; only such rows get per-width checks. */
  ok: boolean;
}

function finding(code: ViolationCode, block: string | undefined, details: string): Finding {
  return { code, ...(block === undefined ? {} : { block }), details };
}

/** coverage.blocks for the rows present at one width, top to bottom. */
export function checkOrder(rows: readonly Row[], order: string[]): Finding[] {
  const placed = rows.flatMap((row) => row.boxes.map((box) => box.block));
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

/** Font size SPEC 3.4 assigns a block (text and composite blocks take textSize), or undefined for images. */
export function expectedFontSize(block: Block, tier: Tier): number | undefined {
  if (block.kind === 'image') return undefined;
  if (block.kind === 'heading') return tier.headingSizes[block.level - 1];
  return tier.textSize;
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

/** A menu bar or footer always, a divider or moving banner while it has no span of its own (SPEC 3.3). */
function aloneKind(block: Block): boolean {
  if (block.kind === 'menu' || block.kind === 'footer') return true;
  if (block.kind !== 'divider' && block.kind !== 'banner') return false;
  return !('span' in block) || block.span === undefined;
}

function checkKinds(row: Row, tier: Tier, blocks: Map<string, Block>, out: Finding[]): void {
  for (const box of row.boxes) {
    const block = blocks.get(box.block);
    if (!block) continue;
    const alone = row.boxes.length === 1 && row.lane === 'full';
    if (block.kind === 'heading' && !alone) {
      out.push(finding('heading.row', box.block, `heading shares its row or is in the ${row.lane} lane`));
    }
    if (aloneKind(block) && !alone) {
      out.push(finding('alone.row', box.block, `${block.kind} shares its row or is in the ${row.lane} lane`));
    }
    const expected = expectedFontSize(block, tier);
    if (expected !== undefined && box.fontSize !== expected) {
      out.push(finding('snap.font', box.block, `fontSize ${box.fontSize ?? 'none'}, expected ${expected}`));
    }
  }
}

/** What the structural rules read from the page and its preset. */
export interface PageRules {
  blocks: Map<string, Block>;
  powers: readonly number[];
  composition: Composition;
}

export function rowFacts(row: Row, tier: Tier, { blocks, powers, composition }: PageRules): RowFacts {
  const structure: Finding[] = [];
  const ok = checkColumns(row, tier.columns, structure);
  // SPEC 6.4: after align.column fails, the rest of the row is not checked.
  if (!ok) return { structure, ok };
  checkFill(row, tier, structure);
  checkKinds(row, tier, blocks, structure);
  structure.push(...checkDefaultLane(row, tier, blocks));
  structure.push(...checkSplit(row, tier, powers));
  if (row.align === undefined) structure.push(...checkBaselines(row, blocks));
  structure.push(...checkCentre(row, tier, blocks, composition));
  structure.push(...checkPictures(row, tier, blocks, composition));
  return { structure, ok };
}
