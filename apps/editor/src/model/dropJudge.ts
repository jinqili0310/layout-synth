/**
 * Where a dragged block may go (docs/editor/grid.md, "Moving blocks"). Only drops the solver accepts are offered:
 * before or after a block (its own row), or beside a block, split at a snapped column edge or ratio guide, in
 * tiers of 8 or more columns. Everywhere else the verdict is "blocked" with a short reason, and no target is
 * shown. The result is only ever a block order and span or beside hints (SPEC 2.6); the solver places it.
 */
import type { PlacedBox } from './geometry';
import type { SplitTarget } from './grid';
import type { BesideDrop } from './hints';
import type { Insertion } from './insertion';
import { START_SECTION } from './sections';

/** A drop point; a beside drop also carries its side and the split it snapped to. */
export interface DropTarget extends Insertion {
  side?: BesideDrop['side'];
  split?: SplitTarget;
}

export type DropVerdict =
  | { kind: 'drop'; target: DropTarget; label: string }
  | { kind: 'blocked'; reason: string; near?: string };

/** The split a beside drop on `box` at page x snaps to, or undefined where the lane has no split. */
export type SplitAt = (box: PlacedBox, x: number) => SplitTarget | undefined;

/** What is being dragged: a block on the page (with its id), or a new or unknown block. */
export interface DropSubject {
  id?: string;
  heading: boolean;
  /** The block already asks to sit beside the one before it. */
  beside?: boolean;
}

export interface DropContext {
  boxes: readonly PlacedBox[];
  /** Page size in page pixels; y is measured from the top of the content, which starts `pad` below the page. */
  width: number;
  height: number;
  pad: number;
  /** Whether span and beside hints count at this width (8 or more columns). */
  hintsApply: boolean;
  splitAt: SplitAt;
  /** Block ids in page order, and each block's name and section key. */
  order: readonly string[];
  name(id: string): string;
  section(id: string): string;
  sectionName(key: string): string;
}

export const REASONS = {
  offPage: 'Drop it on the page',
  here: 'It is already here',
  narrow: 'Side by side needs 8 or more columns; widen the page',
  headingBeside: 'A heading always takes the full width',
  besideHeading: 'Nothing can sit beside a heading',
  noSplit: 'No column edge to split this row at',
} as const;

function nearest(boxes: readonly PlacedBox[], x: number, y: number): PlacedBox | undefined {
  let best: PlacedBox | undefined;
  let bestDistance = Infinity;
  for (const box of boxes) {
    const dx = x < box.x ? box.x - x : x > box.x + box.width ? x - box.x - box.width : 0;
    const dy = y < box.y ? box.y - y : y > box.y + box.height ? y - box.y - box.height : 0;
    const distance = dx * dx + dy * dy;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = box;
    }
  }
  return best;
}

/** Near its top and bottom edges a box always means above or below, even in its side quarters. */
const EDGE = 24;

/** The left or right quarter of the box, when the point is inside it and away from its top and bottom edges. */
function sideOf(box: PlacedBox, x: number, y: number): BesideDrop['side'] | undefined {
  const edge = Math.min(EDGE, box.height / 4);
  if (y < box.y + edge || y > box.y + box.height - edge) return undefined;
  const quarter = box.width / 4;
  if (x >= box.x && x < box.x + quarter) return 'left';
  return x > box.x + box.width - quarter && x <= box.x + box.width ? 'right' : undefined;
}

/** The share of the row the dropped block asks for at the outer edge of a side quarter, and at its inner edge. */
const SHARE = { outer: 1 / 4, inner: 2 / 3 } as const;

/**
 * Where on the box a beside drop splits: the pointer's depth into the side quarter, from the outer edge (the
 * dropped block takes a quarter of the row) to the inner edge (two thirds). The raw pointer x would only ever
 * offer the outermost columns, because the quarter is the only place a beside drop can start.
 */
export function splitPoint(box: PlacedBox, side: BesideDrop['side'], x: number): number {
  const quarter = box.width / 4;
  const depth = side === 'left' ? (x - box.x) / quarter : (box.x + box.width - x) / quarter;
  const share = SHARE.outer + (SHARE.inner - SHARE.outer) * Math.min(1, Math.max(0, depth));
  return box.x + box.width * (side === 'left' ? share : 1 - share);
}

function besideVerdict(ctx: DropContext, subject: DropSubject, box: PlacedBox, side: BesideDrop['side'], x: number): DropVerdict {
  const near = box.id;
  if (subject.id === box.id) return { kind: 'blocked', reason: REASONS.here, near };
  if (!ctx.hintsApply) return { kind: 'blocked', reason: REASONS.narrow, near };
  if (subject.heading) return { kind: 'blocked', reason: REASONS.headingBeside, near };
  if (box.kind === 'heading') return { kind: 'blocked', reason: REASONS.besideHeading, near };
  const split = ctx.splitAt(box, splitPoint(box, side, x));
  if (!split) return { kind: 'blocked', reason: REASONS.noSplit, near };
  const target: DropTarget = { id: box.id, where: side === 'left' ? 'before' : 'after', beside: true, side, split };
  return { kind: 'drop', target, label: `Beside ${ctx.name(box.id)} · ${split.sideLabel[side]}` };
}

/** The section the block lands in: after a block it joins that block's section; before one, the section above. */
function landingSection(ctx: DropContext, subject: DropSubject, box: PlacedBox, where: Insertion['where']): string {
  if (where === 'after' || box.kind !== 'heading') return ctx.section(box.id);
  const rest = ctx.order.filter((id) => id !== subject.id);
  const above = rest[rest.indexOf(box.id) - 1];
  return above === undefined ? START_SECTION : ctx.section(above);
}

function rowVerdict(ctx: DropContext, subject: DropSubject, box: PlacedBox, y: number): DropVerdict {
  const where: Insertion['where'] = y < box.y + box.height / 2 ? 'before' : 'after';
  if (subject.id !== undefined) {
    const from = ctx.order.indexOf(subject.id);
    const slot = ctx.order.indexOf(box.id) + (where === 'after' ? 1 : 0);
    if (from >= 0 && (slot === from || slot === from + 1) && !subject.beside) return { kind: 'blocked', reason: REASONS.here, near: box.id };
  }
  const label = `${where === 'before' ? 'Above' : 'Below'} ${ctx.name(box.id)}`;
  const into = landingSection(ctx, subject, box, where);
  const from = subject.id === undefined ? undefined : ctx.section(subject.id);
  const moved = from !== undefined && into !== from;
  return { kind: 'drop', target: { id: box.id, where }, label: moved ? `${label} · into ${ctx.sectionName(into)}` : label };
}

/** The verdict for dropping `subject` at page point (x, y). */
export function judgeDrop(ctx: DropContext, subject: DropSubject, x: number, y: number): DropVerdict {
  if (x < 0 || x > ctx.width || y < -ctx.pad || y > ctx.height + ctx.pad) return { kind: 'blocked', reason: REASONS.offPage };
  const box = nearest(ctx.boxes, x, y);
  if (!box) return { kind: 'blocked', reason: REASONS.offPage };
  const side = sideOf(box, x, y);
  return side ? besideVerdict(ctx, subject, box, side, x) : rowVerdict(ctx, subject, box, y);
}

/** The beside drop a target asks for, if it is one. */
export function besideDrop(target: DropTarget | undefined): BesideDrop | undefined {
  return target?.side && target.split ? { id: target.id, side: target.side, first: target.split.first, second: target.split.second } : undefined;
}
