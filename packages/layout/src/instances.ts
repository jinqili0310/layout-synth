/**
 * Row instances (SPEC 5): the chosen rows of every width, gathered into maximal width intervals per first
 * block. Instances are grouped by the index of their first block, so an edit replaces only the groups of the
 * blocks it touched (edit.ts) and the output is the groups concatenated in block order.
 */
import { MAX_WIDTH, MIN_WIDTH, type LaneName, type TierData } from './data';
import { LayoutError } from './errors';
import { boxDecor, rowRecord } from './decor';
import { textStyle } from './fit';
import { frameRecord, type WidthFrame } from './frame';
import { pathRows, spansOf, type KeyState, type KeyTable, type PathRow } from './keyed';
import type { Prepared } from './prepare';
import { splitField } from './ratio';
import type { Box, Frame, FrameRange, Layout, Row } from './types.generated';

/** A row instance under construction; `row` is the output object and is never changed once built. */
export interface Instance {
  row: Row;
  tier: TierData;
  count: number;
  lane: LaneName;
  spans: number;
  split: number;
  align: boolean;
}

export interface InstanceSource {
  items: readonly Prepared[];
  keys: KeyTable;
  states: readonly KeyState[];
}

function boxesOf(path: PathRow, frame: WidthFrame, items: readonly Prepared[]): Row['boxes'] {
  const spans = spansOf(path.spans);
  let col = frame.tier.lanes[path.lane].first;
  const boxes: Box[] = [];
  spans.forEach((span, j) => {
    const item = items[path.start + j];
    if (!item) throw new LayoutError('layout.data', `row at block index ${path.start} runs past the page`);
    const box: Box = { block: item.id, col, span };
    if (item.kind !== 'image') box.fontSize = textStyle(item, frame).size;
    col += span;
    boxes.push(box);
  });
  const [first, ...rest] = boxes;
  if (!first) throw new LayoutError('layout.data', `row at block index ${path.start} is empty`);
  return boxDecor([first, ...rest], items.slice(path.start, path.start + spans.length), frame);
}

function sameBoxes(a: readonly Box[], b: readonly Box[]): boolean {
  return a.length === b.length && a.every((box, j) => {
    const other = b[j];
    return other !== undefined && box.block === other.block && box.col === other.col && box.span === other.span
      && box.fontSize === other.fontSize && box.bleed === other.bleed && box.slant === other.slant;
  });
}

/** Whether the path row, at the run's frame, is the same row as the instance (SPEC 5.2 rule 3). */
function continues(last: Instance, path: PathRow, frame: WidthFrame, items: readonly Prepared[]): boolean {
  if (last.count !== path.count || last.lane !== path.lane || last.spans !== path.spans || last.split !== path.split || last.align !== path.align) return false;
  return last.tier === frame.tier || sameBoxes(last.row.boxes, boxesOf(path, frame, items));
}

/** Instance groups for the blocks a..b-1: groups[i - a] holds the instances whose first block is i. */
export function buildGroups(source: InstanceSource, a: number, b: number): Instance[][] {
  const groups: Instance[][] = Array.from({ length: Math.max(0, b - a) }, () => []);
  for (const run of source.keys.runs) {
    const state = source.states[run.key];
    const frame = source.keys.frames[run.key];
    if (!state || !frame) throw new LayoutError('layout.data', `no search state for key ${run.key}`);
    for (const path of pathRows(state, a, b)) {
      const group = groups[path.start - a] ?? [];
      const last = group.at(-1);
      if (last && last.row.to === run.from - 1 && continues(last, path, frame, source.items)) {
        last.row.to = run.to;
        const steps = last.row.height;
        if (steps[steps.length - 1]?.[1] !== path.height) steps.push([run.from, path.height]);
        continue;
      }
      const split = splitField(path.split);
      const height: Row['height'] = [[run.from, path.height]];
      const boxes = boxesOf(path, frame, source.items);
      const row = rowRecord({ from: run.from, to: run.to, lane: path.lane, split, align: path.align, height, boxes });
      group.push({ row, tier: frame.tier, count: path.count, lane: path.lane, spans: path.spans, split: path.split, align: path.align });
    }
  }
  return groups;
}

function sameFrame(a: Frame, b: Frame): boolean {
  return a.columns === b.columns && a.margin === b.margin && a.gutter === b.gutter && a.rowGap === b.rowGap
    && a.sectionGap === b.sectionGap && a.baseline === b.baseline;
}

/** One entry per tier over 320..2560, joining neighbours with equal values (SPEC 5.2 rule 1). */
export function buildFrames(keys: KeyTable): Layout['frames'] {
  const frames: FrameRange[] = [];
  for (const run of keys.runs) {
    const source = keys.frames[run.key];
    if (!source) throw new LayoutError('layout.data', `no frame for key ${run.key}`);
    const frame = frameRecord(source);
    const last = frames.at(-1);
    if (last && sameFrame(last.frame, frame)) last.to = run.to;
    else frames.push({ from: run.from, to: run.to, frame });
  }
  const [first, ...rest] = frames;
  if (!first || first.from !== MIN_WIDTH || frames.at(-1)?.to !== MAX_WIDTH) {
    throw new LayoutError('layout.data', 'the frames do not cover the width range');
  }
  return [first, ...rest];
}

export function layoutOf(frames: Layout['frames'], groups: readonly (readonly Instance[])[]): Layout {
  const rows: Row[] = [];
  for (const group of groups) for (const instance of group) rows.push(instance.row);
  return { format: 'layout/2', frames, rows };
}

/** The structure and height of a row at one width. */
export interface ChosenRow {
  lane: Row['lane'];
  split?: Row['split'];
  align?: Row['align'];
  height: number;
  boxes: Row['boxes'];
}

/** The frame and rows of a layout at width w, each row with its height at w (SPEC 5): what a renderer draws. */
export function evaluateLayout(layout: Layout, w: number): { frame: Frame; rows: ChosenRow[] } {
  const range = layout.frames.find((f) => f.from <= w && w <= f.to);
  if (!range) throw new LayoutError('layout.invalid-width', `no frame of the layout covers width ${w}`);
  const rows: ChosenRow[] = [];
  for (const row of layout.rows) {
    if (row.from > w || w > row.to) continue;
    let height = Number.NaN;
    for (const [from, h] of row.height) if (from <= w) height = h;
    rows.push({
      lane: row.lane, ...(row.split === undefined ? {} : { split: row.split }), ...(row.align === undefined ? {} : { align: row.align }),
      height, boxes: row.boxes,
    });
  }
  return { frame: range.frame, rows };
}
