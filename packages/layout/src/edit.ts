/**
 * Incremental re-solve (docs/layout/COST.md section 6). An edit replaces blocks p..p+d-1 with m new blocks.
 * For each search key the dynamic program is resumed at the edit and stopped as soon as everything it would
 * read from then on equals the old state shifted by one constant; the old tail is then reused. Only instance
 * groups whose rows changed for some key are rebuilt, so the result equals a full solve of the edited page.
 */
import { MAX_ROW_BOXES } from './cost';
import { LayoutError } from './errors';
import { buildGroups, type Instance, type InstanceSource } from './instances';
import { emptyState, markPath, rowCount, step, type KeyState, type KeyTable } from './keyed';
import type { Prepared } from './prepare';
import { RowTable } from './rowTable';
import { chainAt, runKind } from './runs';

export interface Splice {
  /** First replaced block, number replaced, number inserted. */
  p: number;
  d: number;
  m: number;
  /** The page's blocks after the edit. */
  items: readonly Prepared[];
}

/**
 * Whether the search may stop after node i: every node a later row can start from (i itself, and the up to
 * three before it not separated from i by a block that stands alone) lies after the inserted blocks and holds the old value
 * plus one constant c. Costs are integers and the tie-break compares differences only, so every later choice
 * is then the old one and every later value the old one plus c. The scan must end inside the blocks after
 * the edit, which are the same in both pages, so that the old page's scan from i - o sees the same nodes: a
 * block that stands alone before the edit, or the start of the page, may end the new scan where the old one would continue
 * into blocks the edit replaced. So the region test comes first and the scan is not clamped at node 0.
 */
function shiftAt(next: KeyState, old: KeyState, items: readonly Prepared[], i: number, edit: Splice): number | undefined {
  const o = edit.m - edit.d;
  let shift: number | undefined;
  for (let j = i; j > i - MAX_ROW_BOXES; j--) {
    if (j < edit.p + edit.m) return undefined;
    if (j < i && items[j]?.alone) break;
    const delta = (next.best[j] ?? Number.NaN) - (old.best[j - o] ?? Number.NaN);
    if (!Number.isFinite(delta) || (shift !== undefined && delta !== shift)) return undefined;
    shift = delta;
  }
  return shift;
}

/**
 * Fresh arrays with the nodes up to p copied (they cannot change). Never the old arrays, even when the block
 * count is unchanged: the stopping test reads old values the resumed search would overwrite.
 */
function nextState(old: KeyState, edit: Splice): KeyState {
  const next = emptyState(old.n + edit.m - edit.d);
  const head = edit.p + 1;
  next.best.set(old.best.subarray(0, head));
  next.meta.set(old.meta.subarray(0, head));
  next.height.set(old.height.subarray(0, head));
  next.spans.set(old.spans.subarray(0, head));
  return next;
}

/** Copies the old nodes after `from - o` to the new state, values raised by `shift`. */
function copyTail(next: KeyState, old: KeyState, from: number, o: number, shift: number): void {
  const src = from - o;
  next.meta.set(old.meta.subarray(src), from);
  next.height.set(old.height.subarray(src), from);
  next.spans.set(old.spans.subarray(src), from);
  for (let i = from; i <= next.n; i++) next.best[i] = (old.best[i - o] ?? Number.NaN) + shift;
}

/** The path node at or below `top` reached from the top of the old path, in new numbering. */
function oldPathNode(old: KeyState, top: number, o: number): number {
  for (let e = top - o; ; e--) if (e <= 0 || old.onPath[e] === 1) return e + o;
}

/** Re-solves one key; returns its new state and the new-numbered nodes [x, q) whose rows may have changed. */
export function resolveKey(old: KeyState, frame: RowTable['frame'], edit: Splice): { state: KeyState; x: number; q: number } {
  const { p, m, d, items } = edit;
  const o = m - d;
  const next = nextState(old, edit);
  const table = new RowTable(frame, items, Math.max(0, p - MAX_ROW_BOXES + 1));
  let q = next.n;
  for (let i = p; ; i++) {
    if (i > p) step(next, i, table);
    const shift = i >= p + m ? shiftAt(next, old, items, i, edit) : undefined;
    if (shift !== undefined && i < next.n) {
      copyTail(next, old, i + 1, o, shift);
      q = oldPathNode(old, i, o);
      break;
    }
    if (i >= next.n) break;
  }
  // The old path's nodes up to p keep their numbers; the first one the new path reaches is where they merge.
  let x = q;
  while (x > p || old.onPath[x] !== 1) x -= rowCount(next, x) || x;
  joinPath(next, old, x, q, o);
  return { state: next, x, q };
}

/** onPath of the new state: the old path up to x, the new rows from x to q, and the old path from q, shifted. */
function joinPath(next: KeyState, old: KeyState, x: number, q: number, o: number): void {
  next.onPath.set(old.onPath.subarray(0, x + 1));
  next.onPath.set(old.onPath.subarray(q - o), q);
  markPath(next, q, x);
}

/**
 * The edit grown to whole runs (SPEC 3.7, `run.span`): a run's span depends on all its members, so the blocks of the
 * runs through the blocks just before and just after the edit are re-solved as if replaced. They are the same blocks
 * in both pages, so the old runs that met the edit are inside the grown one.
 */
function widenSplice(edit: Splice): Splice {
  const { p, d, m, items } = edit;
  const back = p > 0 && runKind(items[p - 1]) !== undefined ? p - chainAt(items, p - 1)[0] : 0;
  const after = p + m;
  const ahead = after < items.length && runKind(items[after]) !== undefined ? chainAt(items, after)[1] - after : 0;
  if (back === 0 && ahead === 0) return edit;
  return { p: p - back, d: d + back + ahead, m: m + back + ahead, items };
}

export interface GroupEdit {
  states: KeyState[];
  groups: Instance[][];
  /** Groups a..b-1 of the new page replace groups a..b-o-1 of the old one. */
  a: number;
  b: number;
}

/**
 * Re-solves every key and rebuilds the instance groups whose rows may have changed. The old states and
 * groups are left as they were, so a failed edit leaves the solver unchanged.
 */
export function applySplice(keys: KeyTable, old: readonly KeyState[], groups: readonly Instance[][], given: Splice): GroupEdit {
  const edit = widenSplice(given);
  let a = edit.p;
  let b = edit.p + edit.m;
  const states = old.map((state, key) => {
    const frame = keys.frames[key];
    if (!frame) throw new LayoutError('layout.data', `no frame for key ${key}`);
    const result = resolveKey(state, frame, edit);
    a = Math.min(a, result.x);
    b = Math.max(b, result.q);
    return result.state;
  });
  const o = edit.m - edit.d;
  const source: InstanceSource = { items: edit.items, keys, states };
  const rebuilt = buildGroups(source, a, b);
  const next = groups.slice(0, a).concat(rebuilt, groups.slice(b - o));
  return { states, groups: next, a, b };
}
