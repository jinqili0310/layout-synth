/**
 * Per-width rules (SPEC 5.1 and 6.5): column edges, row heights, and the size rules of every box at one
 * width: align.baseline, default.lane (images), clip.text, clip.word, dead.slack, dead.centre, align.needless, clip.crop, clip.width,
 * cap.image and ratio.siblings.
 */
import type { PageFontTables, Tier } from '../data';
import { DEFAULT_PAGE_FONTS, LIMITS } from '../data';
import { breakLines, measureText } from '../text';
import type { Block, Box, Row, ViolationCode } from '../types';
import { checkCentred, isSlack } from './centre';
import { compositeNeed, isComposite, type PartGrid, type PartNeed } from './composite';
import { drawnWidth } from './composition';
import { checkDefaultImage } from './defaults';
import { RATIO_COLUMNS, boxEdges, checkBaselines, isPower } from './ratio';

export type Emit = (code: ViolationCode, block: string | undefined, details: string) => void;

export interface Grid {
  left: Int32Array;
  right: Int32Array;
}

export function createGrid(): Grid {
  return { left: new Int32Array(12), right: new Int32Array(12) };
}

/** Column edges at width w (SPEC 3.2), written into grid. */
export function fillGrid(grid: Grid, w: number, tier: Tier, maxContentWidth: number): void {
  const n = tier.columns;
  const g = tier.gutter;
  const content = Math.min(w - 2 * tier.margin, maxContentWidth);
  const x0 = Math.floor((w - content) / 2);
  const shared = content - (n - 1) * g;
  for (let i = 0; i < n; i++) {
    grid.left[i] = x0 + i * g + Math.floor((i * shared) / n);
    grid.right[i] = x0 + i * g + Math.floor(((i + 1) * shared) / n);
  }
}

/** Lines a text or composite box needs at a width, of `lineHeight` each (SPEC 4.3 and 2.5). */
export type Need = (size: number, width: number, lineHeight: number, grid?: PartGrid) => PartNeed;

export interface BoxState {
  box: Box;
  block: Block | undefined;
  need: Need | undefined;
  /** An image's caption lines at a box width (SPEC 3.4); undefined without a caption. */
  caption: ((size: number, width: number) => PartNeed) | undefined;
  lineHeight: number;
  lastWidth: number;
  last: PartNeed;
}

/** An image's caption, broken in the body font at the box's width (SPEC 3.4); undefined for other blocks and images without one. */
export function captionOf(block: Block | undefined, fonts: PageFontTables = DEFAULT_PAGE_FONTS): BoxState['caption'] {
  if (block?.kind !== 'image' || block.caption === undefined) return undefined;
  const text = measureText(block.caption, fonts.body);
  return (size, width) => breakLines(text, size, width);
}

/** The need function of a text, heading or composite block in the page's fonts (SPEC 2.7); undefined for images. */
export function needOf(block: Block | undefined, fonts: PageFontTables = DEFAULT_PAGE_FONTS): Need | undefined {
  if (!block || block.kind === 'image') return undefined;
  if (isComposite(block)) return compositeNeed(block, fonts);
  const text = measureText(block.text, block.kind === 'heading' ? fonts.display : fonts.body);
  return (size, width) => breakLines(text, size, width);
}

export interface RowState {
  row: Row;
  ok: boolean;
  boxes: BoxState[];
  cursor: number;
  /** Every box with a first baseline has the same one (align.firstBaseline, judged even when the row is centred). */
  baselinesAgree: boolean;
  /** Lines of slack a box may leave: two in a row of two or more cards and prices (SPEC 6.5), else one. */
  slack: number;
}

const SURFACES: ReadonlySet<string> = new Set(['card', 'price']);

export function rowState(row: Row, ok: boolean, tier: Tier, blocks: Map<string, Block>, fonts: PageFontTables): RowState {
  const boxes = row.boxes.map((box): BoxState => {
    const block = blocks.get(box.block);
    const lineHeight = block?.kind === 'heading' ? (tier.headingLineHeights[block.level - 1] ?? 0) : tier.textLineHeight;
    return { box, block, need: needOf(block, fonts), caption: captionOf(block, fonts), lineHeight, lastWidth: -1, last: { lines: 0, overflow: false } };
  });
  const surfaces = boxes.length >= 2 && boxes.every((box) => SURFACES.has(box.block?.kind ?? ''));
  return { row, ok, boxes, cursor: 0, baselinesAgree: checkBaselines(row, blocks).length === 0, slack: surfaces ? 2 : 1 };
}

/** Row height at w from the row's step function (SPEC 5). Widths are visited in increasing order. */
export function heightAt(state: RowState, w: number): number {
  const steps = state.row.height;
  if ((steps[state.cursor]?.[0] ?? 0) > w) state.cursor = 0;
  while ((steps[state.cursor + 1]?.[0] ?? Number.POSITIVE_INFINITY) <= w) state.cursor++;
  return steps[state.cursor]?.[1] ?? 0;
}

function checkText(state: BoxState, width: number, height: number, grid: PartGrid, emit: Emit): void {
  if (!state.need) return;
  if (state.lastWidth !== width) {
    state.last = state.need(state.box.fontSize ?? 0, width, state.lineHeight, grid);
    state.lastWidth = width;
  }
  const { lines, overflow } = state.last;
  const id = state.box.block;
  if (overflow) emit('clip.word', id, `a word is wider than the measure of a ${width} px box`);
  const needed = lines * state.lineHeight;
  if (needed > height) emit('clip.text', id, `${lines} lines of ${state.lineHeight} px need ${needed} px, the box is ${height} px`);
}

/** The caption's height c at box width `width` (SPEC 3.4), with clip.word for a caption word wider than the measure. */
function captionHeight(state: BoxState, width: number, tier: Tier, emit: Emit): number {
  if (!state.caption) return 0;
  const { lines, overflow } = state.caption(tier.textSize, width);
  if (overflow) emit('clip.word', state.box.block, `a caption word is wider than the measure of a ${width} px box`);
  return lines * tier.textLineHeight;
}

/** clip.crop against the drawn width W' of a bleeding box (SPEC 5.1), and cap.image, both on the picture's height P = H - c (3.4). */
function checkImage(block: Block, size: { width: number; height: number; cap: number }, emit: Emit): void {
  if (block.kind !== 'image') return;
  const { width, height, cap } = size;
  const an = block.aspect[0] ?? 0;
  const ad = block.aspect[1] ?? 0;
  const t = block.cropTolerance ?? LIMITS.image.cropToleranceDefault;
  const scaled = 100 * ad * width;
  if ((100 - t) * an * height > scaled || scaled > (100 + t) * an * height) {
    emit('clip.crop', block.id, `box ${width}x${height} is outside ${t}% of aspect ${an}:${ad}`);
  }
  if (height > cap) emit('cap.image', block.id, `height ${height} is above the device cap ${cap}`);
}

function checkWidth(block: Block, width: number, emit: Emit): void {
  if (block.kind !== 'text' && block.kind !== 'image') return;
  if (width < (block.minWidth ?? 0)) emit('clip.width', block.id, `width ${width} is below minWidth ${block.minWidth}`);
  if (block.maxWidth !== undefined && width > block.maxWidth) emit('clip.width', block.id, `width ${width} is above maxWidth ${block.maxWidth}`);
}

export interface WidthContext {
  w: number;
  tier: Tier;
  powers: readonly number[];
  grid: Grid;
  baseline: number;
  cap: number;
}

export function checkRowAt(state: RowState, ctx: WidthContext, emit: Emit): void {
  const height = heightAt(state, ctx.w);
  if (height % ctx.baseline !== 0) emit('align.baseline', state.row.boxes[0]?.block, `row height ${height} is not a multiple of ${ctx.baseline}`);
  const edges = boxEdges(state.row, ctx.tier, ctx.grid.left, ctx.grid.right, ctx.powers);
  const widths = edges.map(([left, right]) => right - left);
  if (ctx.tier.columns >= RATIO_COLUMNS) checkSiblings(state.row, widths, ctx.powers, emit);
  if (state.boxes.length === 1) checkDefaultImage(state.row, state.boxes[0]?.block, ctx, emit);
  const centred = state.row.align !== undefined;
  const grid = { columns: ctx.tier.columns, gutter: ctx.tier.gutter };
  state.boxes.forEach((box, i) => {
    if (!box.block) return;
    const width = widths[i] ?? 0;
    checkText(box, width, height, grid, emit);
    if (!centred && isSlack(box, height, state.slack)) {
      const lines = state.slack === 1 ? 'one line' : `${state.slack} lines`;
      emit('dead.slack', box.box.block, `${height - box.last.lines * box.lineHeight} px below the last line, more than ${lines} of ${box.lineHeight} px`);
    }
    const picture = height - captionHeight(box, width, ctx.tier, emit);
    checkImage(box.block, { width: drawnWidth(box.box, width, ctx.tier.margin), height: picture, cap: ctx.cap }, emit);
    checkWidth(box.block, width, emit);
  });
  if (centred) checkCentred(state, height, emit);
}

function checkSiblings(row: Row, widths: number[], powers: readonly number[], emit: Emit): void {
  for (let i = 1; i < widths.length; i++) {
    const a = widths[i - 1] ?? 0;
    const b = widths[i] ?? 0;
    if (!isPower(a, b, powers)) emit('ratio.siblings', row.boxes[i]?.block, `widths ${a} and ${b} are not in a ratio r^k within 2%`);
  }
}
