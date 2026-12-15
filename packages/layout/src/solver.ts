/**
 * The solve API (docs/layout/COST.md, "API"). A solver validates and measures the page once; `at(w)` is a pure
 * function of the page and w, `layout()` the whole layout/2, and the edit methods change the page and return
 * the new layout, re-solving only what the edit can affect (edit.ts).
 */
import { profileFor, type CostProfile } from './cost';
import { presetFor, type LaneName, type PresetData } from './data';
import { applySplice } from './edit';
import { LayoutError } from './errors';
import { textStyle } from './fit';
import { frameAt, type WidthFrame } from './frame';
import { buildFrames, buildGroups, layoutOf, type Instance } from './instances';
import { buildKeyTable, solveKey, type KeyState, type KeyTable } from './keyed';
import { pageFonts } from './fonts';
import { prepareBlocks, type Prepared } from './prepare';
import { evaluateRow, type RowChoice } from './row';
import { RowTable } from './rowTable';
import { boxDecor } from './decor';
import { searchRows, type RowPlan } from './search';
import type { Block, Box, Composition, Layout, LayoutPage, Row } from './types.generated';
import { requireValidPage, requireValidSplice } from './validate';

export interface SolvedRow {
  lane: LaneName;
  /** Present on a ratio row (SPEC 3.6). */
  split?: number;
  /** True on a centred row (SPEC 2.8). */
  align?: boolean;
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

/** How to turn the previous layout's rows into the new ones: rows.splice(index, deleteCount, ...rows). */
export interface LayoutDiff {
  index: number;
  deleteCount: number;
  rows: Row[];
}

export interface EditResult {
  layout: Layout;
  /** Splices that turn the previous layout's rows into the new ones, applied in order. */
  diff: LayoutDiff[];
}

export interface Solver {
  /** The current page (a new object after each edit; the input is never changed). */
  readonly page: LayoutPage;
  at(w: number): WidthSolution;
  /** One row on a given lane and spans for blocks start..end-1, or undefined when infeasible. */
  rowAt(w: number, start: number, end: number, placement: { lane: LaneName; spans: readonly number[]; split?: number }): RowChoice | undefined;
  /** The whole layout, 320 to 2560 px, in canonical form; equals at(w) at every width (COST.md section 5). */
  layout(): Layout;
  /** Replaces deleteCount blocks at index with `blocks`; the result equals solve() of the edited page. */
  splice(index: number, deleteCount: number, blocks: readonly unknown[]): EditResult;
  insert(index: number, block: unknown): EditResult;
  delete(index: number): EditResult;
  update(index: number, block: unknown): EditResult;
  /**
   * Moves the block at `from` so that it ends up at index `to`: a delete and an insert, so each re-solves
   * only near its own place however far apart they are.
   */
  move(from: number, to: number): EditResult;
}

/** The kept search of every key and the instance groups built from it. */
interface Solved {
  keys: KeyTable;
  states: KeyState[];
  groups: Instance[][];
  frames: Layout['frames'];
  layout: Layout;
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
  const [first, ...rest] = boxes;
  if (!first) throw new LayoutError('layout.infeasible', `row at block index ${plan.start} is empty`);
  return boxDecor([first, ...rest], items.slice(plan.start, plan.end), frame);
}

function solveAll(preset: PresetData, profile: CostProfile, composition: Composition, items: readonly Prepared[]): Solved {
  const keys = buildKeyTable(preset, profile, composition);
  const states = keys.frames.map((frame) => solveKey(new RowTable(frame, items), items.length));
  const groups = buildGroups({ items, keys, states }, 0, items.length);
  const frames = buildFrames(keys);
  return { keys, states, groups, frames, layout: layoutOf(frames, groups) };
}

function countRows(groups: readonly (readonly Instance[])[], from: number, to: number): number {
  let count = 0;
  for (let i = from; i < to; i++) count += groups[i]?.length ?? 0;
  return count;
}

export function createSolver(input: unknown): Solver {
  let page = requireValidPage(input);
  const preset = presetFor(page.heuristic, page.density, page.spacing);
  const profile = profileFor(page.variant);
  const composition = page.composition ?? 'calm';
  const fonts = pageFonts(page.fonts);
  let items = prepareBlocks(page.blocks, fonts);
  let solved: Solved | undefined;
  const full = (): Solved => {
    solved ??= solveAll(preset, profile, composition, items);
    return solved;
  };

  const splice = (index: number, deleteCount: number, blocks: readonly unknown[]): EditResult => {
    const nextPage = requireValidSplice(page, index, deleteCount, blocks);
    const before = full();
    const added = nextPage.blocks.slice(index, nextPage.blocks.length - page.blocks.length + deleteCount + index);
    const nextItems = [...items.slice(0, index), ...prepareBlocks(added, fonts), ...items.slice(index + deleteCount)];
    const edit = { p: index, d: deleteCount, m: added.length, items: nextItems };
    const { states, groups, a, b } = applySplice(before.keys, before.states, before.groups, edit);
    const layout = layoutOf(before.frames, groups);
    const diff: LayoutDiff[] = [{
      index: countRows(before.groups, 0, a),
      deleteCount: countRows(before.groups, a, b - edit.m + edit.d),
      rows: groups.slice(a, b).flat().map((instance) => instance.row),
    }];
    page = nextPage;
    items = nextItems;
    solved = { ...before, states, groups, layout };
    return { layout, diff };
  };

  return {
    get page() { return page; },
    at(w) {
      const frame = frameAt(preset, w, profile, composition);
      const rows = searchRows(frame, items).map((plan): SolvedRow => {
        const row: SolvedRow = { lane: plan.choice.lane, height: plan.choice.height, boxes: boxesOf(plan, frame, items), cost: plan.choice.cost };
        if (plan.choice.split !== 0) row.split = plan.choice.split;
        if (plan.choice.align) row.align = true;
        return row;
      });
      return { w, frame, rows, cost: rows.reduce((sum, row) => sum + row.cost, 0) };
    },
    layout: () => full().layout,
    rowAt(w, start, end, placement) {
      return evaluateRow({ frame: frameAt(preset, w, profile, composition), items, start, end }, placement.lane, placement.spans, Number.POSITIVE_INFINITY, placement.split ?? 0);
    },
    splice,
    insert: (index, block) => splice(index, 0, [block]),
    delete: (index) => splice(index, 1, []),
    update: (index, block) => splice(index, 1, [block]),
    move(from, to) {
      const n = page.blocks.length;
      const block: Block | undefined = page.blocks[from];
      if (!block || !Number.isInteger(from) || !Number.isInteger(to) || to < 0 || to >= n) {
        throw new LayoutError('layout.invalid-edit', `cannot move block ${from} to ${to} in a page of ${n}`);
      }
      const removed = splice(from, 1, []);
      const inserted = splice(to, 0, [block]);
      return { layout: inserted.layout, diff: [...removed.diff, ...inserted.diff] };
    },
  };
}

export function solveAt(page: unknown, w: number): WidthSolution {
  return createSolver(page).at(w);
}
