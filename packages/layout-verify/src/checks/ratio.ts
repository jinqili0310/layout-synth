/**
 * Ratio rows and sibling rules (SPEC 3.6, 2.5 and 6.4 to 6.5): the nominal columns of a ratio row, the edges
 * of its boxes at a width, first baselines, and the power-of-r test on adjacent widths.
 */
import { MILLION, type Tier } from '../data';
import type { Block, Row } from '../types';
import { compositeBaseline, isComposite } from './composite';
import type { Finding } from './structure';

/** Ratio rules apply from this many columns up (SPEC 3.6). */
export const RATIO_COLUMNS = 8;

/** The narrow share of `total`, rounded half up: total / (1 + r^|k|) with r^|k| = powers[|k|] / P0. */
function narrow(total: number, k: number, powers: readonly number[]): number {
  const q = MILLION + (powers[Math.abs(k)] ?? 0);
  return Math.floor((2 * total * MILLION + q) / (2 * q));
}

/** The nominal [col, span] pairs of the two boxes of a ratio row with split k in a lane first..last. */
export function nominalColumns(first: number, last: number, k: number, powers: readonly number[]): [number, number][] {
  const columns = last - first + 1;
  const small = Math.max(1, Math.min(columns - 1, narrow(columns, k, powers)));
  const span0 = k > 0 ? columns - small : small;
  return [[first, span0], [first + span0, columns - span0]];
}

/** ratio.split: a split on a row that is not a two-box row of nominal columns in a tier of 8+ columns. */
export function checkSplit(row: Row, tier: Tier, powers: readonly number[]): Finding[] {
  if (row.split === undefined) return [];
  const first = row.boxes[0]?.block;
  if (row.boxes.length !== 2) return [{ code: 'ratio.split', block: first, details: `split ${row.split} on a row of ${row.boxes.length} boxes` }];
  if (tier.columns < RATIO_COLUMNS) return [{ code: 'ratio.split', block: first, details: `split ${row.split} in a tier of ${tier.columns} columns` }];
  const lane = tier.lanes[row.lane];
  const nominal = nominalColumns(lane.first, lane.last, row.split, powers);
  const wrong = row.boxes.findIndex((box, i) => box.col !== nominal[i]?.[0] || box.span !== nominal[i]?.[1]);
  if (wrong < 0) return [];
  const [col, span] = nominal[wrong] ?? [0, 0];
  return [{ code: 'ratio.split', block: row.boxes[wrong]?.block, details: `box ${wrong} of split ${row.split} should be col ${col} span ${span}` }];
}

/** Twice how far below its box's top a block's first line of text starts, in lines (SPEC 2.5), or undefined. */
export function firstBaseline(block: Block | undefined): number | undefined {
  if (!block || block.kind === 'image') return undefined;
  if (block.kind === 'text' || block.kind === 'heading') return 0;
  return isComposite(block) ? compositeBaseline(block) : undefined;
}

/** align.firstBaseline: two boxes of a row that both draw text start it at different offsets (rows without `align`). */
export function checkBaselines(row: Row, blocks: Map<string, Block>): Finding[] {
  let reference: { id: string; beta: number } | undefined;
  const out: Finding[] = [];
  for (const box of row.boxes) {
    const beta = firstBaseline(blocks.get(box.block));
    if (beta === undefined) continue;
    if (!reference) reference = { id: box.block, beta };
    else if (beta !== reference.beta) {
      out.push({ code: 'align.firstBaseline', block: box.block, details: `first line ${beta / 2} lines down, ${reference.id}'s is ${reference.beta / 2}` });
    }
  }
  return out;
}

/**
 * Left and right edges of each box at a width (SPEC 5.1 and 3.6): the column edges of its columns, or for
 * box 1 of a ratio row the guide. `left` and `right` are the grid's column edges.
 */
export function boxEdges(row: Row, tier: Tier, left: Int32Array, right: Int32Array, powers: readonly number[]): [number, number][] {
  const edges = row.boxes.map((box): [number, number] => [left[box.col] ?? 0, right[box.col + box.span - 1] ?? 0]);
  if (row.split === undefined || edges.length !== 2) return edges;
  const lane = tier.lanes[row.lane];
  const start = left[lane.first] ?? 0;
  const end = right[lane.last] ?? 0;
  const usable = end - start - tier.gutter;
  const small = narrow(usable, row.split, powers);
  const width0 = row.split > 0 ? usable - small : small;
  return [[start, start + width0], [start + width0 + tier.gutter, end]];
}

/** True when hi : lo is r^k within 2% for some k in 0..4 (SPEC 6.5 ratio.siblings). */
export function isPower(a: number, b: number, powers: readonly number[]): boolean {
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return powers.some((p) => 50 * Math.abs(MILLION * hi - p * lo) <= p * lo);
}
