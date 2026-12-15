/**
 * The rules of where a dragged block may go (docs/editor/grid.md, "Moving blocks"): one predicate for a place
 * between blocks, one for a place beside a block. Both the list of every legal target shown when a drag starts and
 * the verdict at the pointer (dropJudge.ts) are built from these, so a target that is shown always drops, and
 * every drop that is allowed is shown. The result is only ever a block order and span or beside hints (SPEC 2.6);
 * the solver places it.
 */
import type { PlacedBox } from './geometry';
import type { SplitTarget } from './grid';
import type { BesideDrop } from './hints';
import type { Insertion } from './insertion';
import { START_SECTION } from './sections';

/** Kinds with a full-lane row of their own (SPEC 3.3). */
export function standsAlone(kind: string): boolean {
  return kind === 'heading' || kind === 'menu' || kind === 'footer';
}

/** A drop point; a beside drop also carries its side and the split it snapped to. */
export interface DropTarget extends Insertion {
  side?: BesideDrop['side'];
  split?: SplitTarget;
}

export type DropVerdict =
  | { kind: 'drop'; target: DropTarget; label: string; /** The legal target it is (legalTargets). */ key: string }
  | { kind: 'blocked'; reason: string; near?: string };

/** The split a beside drop on `box` at page x snaps to, or undefined where the lane has no split. */
export type SplitAt = (box: PlacedBox, x: number) => SplitTarget | undefined;

/** What is being dragged: a block on the page (with its id), or a new or unknown block. */
export interface DropSubject {
  id?: string;
  /** A heading, menu bar or footer: it always has a full-width row of its own (SPEC 3.3). */
  alone: boolean;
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
  /** Where the dropped block would sit beside `box`, split at `split`: its left and right edge. */
  outline(box: PlacedBox, side: BesideDrop['side'], split: SplitTarget): { x0: number; x1: number };
  /** Block ids in page order, and each block's name and section key. */
  order: readonly string[];
  name(id: string): string;
  section(id: string): string;
  sectionName(key: string): string;
  /** The site's top and footer (site.ts): the top stays first and the footer last on every page. */
  pinned?: ReadonlySet<string>;
}

export const REASONS = {
  offPage: 'Drop it on the page',
  here: 'It is already here',
  narrow: 'Side by side needs 8 or more columns; widen the page',
  aloneBeside: 'Headings, menu bars and footers take the full width',
  besideHeading: 'Nothing can sit beside a heading',
  besideBar: 'Nothing can sit beside a menu bar or footer',
  noSplit: 'No column edge to split this row at',
  aboveTop: 'The top of every page stays first',
  belowFooter: 'The footer of every page stays last',
} as const;

/** Why the subject can't go into slot `slot` of the page order (between two blocks), or undefined if it can. */
export function slotRule(ctx: DropContext, subject: DropSubject, slot: number): string | undefined {
  if (slot === 0 && ctx.pinned?.has(ctx.order[0] ?? '')) return REASONS.aboveTop;
  if (slot === ctx.order.length && ctx.pinned?.has(ctx.order[slot - 1] ?? '')) return REASONS.belowFooter;
  if (subject.id === undefined || subject.beside) return undefined;
  const from = ctx.order.indexOf(subject.id);
  return from >= 0 && (slot === from || slot === from + 1) ? REASONS.here : undefined;
}

/** Why the subject can't sit beside `box`, or undefined if it can. */
export function besideRule(ctx: DropContext, subject: DropSubject, box: PlacedBox): string | undefined {
  if (subject.id === box.id) return REASONS.here;
  if (!ctx.hintsApply) return REASONS.narrow;
  if (subject.alone) return REASONS.aloneBeside;
  if (box.kind === 'heading') return REASONS.besideHeading;
  return standsAlone(box.kind) ? REASONS.besideBar : undefined;
}

/** Near its top and bottom edges a box always means above or below, even in its side quarters. */
const EDGE = 24;

/** The part of a box where a drop goes beside it: its left or right quarter, away from its top and bottom edges. */
export function sideZone(box: PlacedBox, side: BesideDrop['side']): { x0: number; x1: number; y0: number; y1: number } {
  const edge = Math.min(EDGE, box.height / 4);
  const quarter = box.width / 4;
  const [x0, x1] = side === 'left' ? [box.x, box.x + quarter] : [box.x + box.width - quarter, box.x + box.width];
  return { x0, x1, y0: box.y + edge, y1: box.y + box.height - edge };
}

/** The side quarter of the box the point is in, if any. */
export function sideOf(box: PlacedBox, x: number, y: number): BesideDrop['side'] | undefined {
  const left = sideZone(box, 'left');
  if (y < left.y0 || y > left.y1) return undefined;
  if (x >= left.x0 && x < left.x1) return 'left';
  const right = sideZone(box, 'right');
  return x > right.x0 && x <= right.x1 ? 'right' : undefined;
}

/** The share of the row the dropped block asks for at the outer edge of a side quarter, and at its inner edge. */
const SHARE = { outer: 1 / 4, inner: 2 / 3 } as const;
/** The depths into the quarter tried, in order, for the target shown at drag start. */
export const SHOWN_DEPTHS = [0.5, 0, 1, 0.25, 0.75] as const;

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

/** The point at `depth` (0 outer edge, 1 inner edge) into a side quarter, on the box's middle line. */
export function depthPoint(box: PlacedBox, side: BesideDrop['side'], depth: number): number {
  const quarter = box.width / 4;
  return side === 'left' ? box.x + quarter * depth : box.x + box.width - quarter * depth;
}

/** The section the block lands in: after a block it joins that block's section; before one, the section above. */
export function landingSection(ctx: DropContext, subject: DropSubject, box: PlacedBox, where: Insertion['where']): string {
  if (where === 'after' || box.kind !== 'heading') return ctx.section(box.id);
  const rest = ctx.order.filter((id) => id !== subject.id);
  const above = rest[rest.indexOf(box.id) - 1];
  return above === undefined ? START_SECTION : ctx.section(above);
}

export const slotKey = (slot: number): string => `slot:${slot}`;
export const besideKey = (id: string, side: BesideDrop['side']): string => `beside:${id}:${side}`;
