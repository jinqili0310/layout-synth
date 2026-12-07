/**
 * The one edit that turns the worker's page into the next page: nothing, a move of one block (so the solver
 * re-solves only near its two ends, COST.md section 6), or one splice covering everything between the common
 * prefix and the common suffix.
 */
import type { Block } from '@layout-synth/layout';

export type PageEdit =
  | { kind: 'none' }
  | { kind: 'move'; from: number; to: number }
  | { kind: 'splice'; index: number; deleteCount: number; blocks: Block[] };

const keyCache = new WeakMap<Block, string>();

function blockKey(block: Block): string {
  let key = keyCache.get(block);
  if (key === undefined) {
    key = JSON.stringify(block);
    keyCache.set(block, key);
  }
  return key;
}

export function sameBlock(a: Block | undefined, b: Block | undefined): boolean {
  if (a === b) return true;
  return a !== undefined && b !== undefined && blockKey(a) === blockKey(b);
}

function sameRun(a: readonly Block[], aStart: number, b: readonly Block[], bStart: number, length: number): boolean {
  for (let i = 0; i < length; i++) if (!sameBlock(a[aStart + i], b[bStart + i])) return false;
  return true;
}

/** A move of one block within old[p..p+k-1] that gives next[p..p+k-1], when there is one. */
function detectMove(prev: readonly Block[], next: readonly Block[], p: number, k: number): PageEdit | undefined {
  if (k < 2) return undefined;
  const last = p + k - 1;
  if (sameBlock(prev[p], next[last]) && sameRun(prev, p + 1, next, p, k - 1)) return { kind: 'move', from: p, to: last };
  if (sameBlock(prev[last], next[p]) && sameRun(prev, p, next, p + 1, k - 1)) return { kind: 'move', from: last, to: p };
  return undefined;
}

export function diffBlocks(prev: readonly Block[], next: readonly Block[]): PageEdit {
  const shortest = Math.min(prev.length, next.length);
  let p = 0;
  while (p < shortest && sameBlock(prev[p], next[p])) p++;
  let s = 0;
  while (s < shortest - p && sameBlock(prev[prev.length - 1 - s], next[next.length - 1 - s])) s++;
  const deleteCount = prev.length - s - p;
  const inserted = next.slice(p, next.length - s);
  if (deleteCount === 0 && inserted.length === 0) return { kind: 'none' };
  if (deleteCount === inserted.length) {
    const move = detectMove(prev, next, p, deleteCount);
    if (move) return move;
  }
  return { kind: 'splice', index: p, deleteCount, blocks: inserted };
}
