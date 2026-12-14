/**
 * Where a dragged block may go, as a verdict at the pointer (`judgeDrop`) and as the list of every legal target
 * shown when a drag starts (`legalTargets`). Both come from the same rules (dropRules.ts): before or after a block,
 * or beside a block, split at a snapped column edge or ratio guide, in tiers of 8 or more columns. Everywhere else
 * the verdict is "blocked" with a short reason, and no target is shown.
 */
import type { PlacedBox } from './geometry';
import type { BesideDrop } from './hints';
import type { Insertion } from './insertion';
import {
  besideKey, besideRule, depthPoint, landingSection, REASONS, sideOf, sideZone, slotKey, slotRule, splitPoint, SHOWN_DEPTHS,
  type DropContext, type DropSubject, type DropTarget, type DropVerdict,
} from './dropRules';

export { REASONS, splitPoint } from './dropRules';
export type { DropContext, DropSubject, DropTarget, DropVerdict, SplitAt } from './dropRules';

/** A place between two blocks: a line across the top or the bottom of a box. */
export interface SlotSpot {
  kind: 'slot';
  key: string;
  slot: number;
  target: DropTarget;
  label: string;
  line: { x0: number; x1: number; y: number };
  /** It starts a section (it sits just above a heading). */
  section: boolean;
}

/** A place beside a block: the split shown at drag start, and the zone of the box that drops there. */
export interface BesideSpot {
  kind: 'beside';
  key: string;
  target: DropTarget;
  label: string;
  outline: { x0: number; x1: number; y: number; height: number };
  zone: { x0: number; x1: number; y0: number; y1: number };
}

export type LegalTarget = SlotSpot | BesideSpot;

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

function besideTarget(ctx: DropContext, box: PlacedBox, side: BesideDrop['side'], x: number): { target: DropTarget; label: string } | undefined {
  const split = ctx.splitAt(box, splitPoint(box, side, x));
  if (!split) return undefined;
  const target: DropTarget = { id: box.id, where: side === 'left' ? 'before' : 'after', beside: true, side, split };
  return { target, label: `Beside ${ctx.name(box.id)} · ${split.sideLabel[side]}` };
}

function besideVerdict(ctx: DropContext, subject: DropSubject, box: PlacedBox, side: BesideDrop['side'], x: number): DropVerdict {
  const reason = besideRule(ctx, subject, box);
  const drop = reason === undefined ? besideTarget(ctx, box, side, x) : undefined;
  if (!drop) return { kind: 'blocked', reason: reason ?? REASONS.noSplit, near: box.id };
  return { kind: 'drop', ...drop, key: besideKey(box.id, side) };
}

function rowLabel(ctx: DropContext, subject: DropSubject, box: PlacedBox, where: Insertion['where']): string {
  const label = `${where === 'before' ? 'Above' : 'Below'} ${ctx.name(box.id)}`;
  const into = landingSection(ctx, subject, box, where);
  const from = subject.id === undefined ? undefined : ctx.section(subject.id);
  return from !== undefined && into !== from ? `${label} · into ${ctx.sectionName(into)}` : label;
}

function rowVerdict(ctx: DropContext, subject: DropSubject, box: PlacedBox, y: number): DropVerdict {
  const where: Insertion['where'] = y < box.y + box.height / 2 ? 'before' : 'after';
  const slot = ctx.order.indexOf(box.id) + (where === 'after' ? 1 : 0);
  const reason = slotRule(ctx, subject, slot);
  if (reason) return { kind: 'blocked', reason, near: box.id };
  return { kind: 'drop', target: { id: box.id, where }, label: rowLabel(ctx, subject, box, where), key: slotKey(slot) };
}

/** The verdict for dropping `subject` at page point (x, y). */
export function judgeDrop(ctx: DropContext, subject: DropSubject, x: number, y: number): DropVerdict {
  if (x < 0 || x > ctx.width || y < -ctx.pad || y > ctx.height + ctx.pad) return { kind: 'blocked', reason: REASONS.offPage };
  const box = nearest(ctx.boxes, x, y);
  if (!box) return { kind: 'blocked', reason: REASONS.offPage };
  const side = sideOf(box, x, y);
  return side ? besideVerdict(ctx, subject, box, side, x) : rowVerdict(ctx, subject, box, y);
}

/** Slot `slot` drawn above the box of the block in it, or else below the block before it. */
function slotSpot(ctx: DropContext, subject: DropSubject, byId: ReadonlyMap<string, PlacedBox>, slot: number): SlotSpot | undefined {
  if (slotRule(ctx, subject, slot)) return undefined;
  const below = byId.get(ctx.order[slot] ?? '');
  const above = byId.get(ctx.order[slot - 1] ?? '');
  const box = below ?? above;
  if (!box) return undefined;
  const where: Insertion['where'] = below ? 'before' : 'after';
  const y = where === 'before' ? box.y : box.y + box.height;
  return {
    kind: 'slot', key: slotKey(slot), slot, target: { id: box.id, where }, label: rowLabel(ctx, subject, box, where),
    line: { x0: box.x, x1: box.x + box.width, y }, section: below?.kind === 'heading',
  };
}

function besideSpot(ctx: DropContext, box: PlacedBox, side: BesideDrop['side']): BesideSpot | undefined {
  const drop = SHOWN_DEPTHS.map((d) => besideTarget(ctx, box, side, depthPoint(box, side, d))).find((t) => t !== undefined);
  if (!drop?.target.split) return undefined;
  const { x0, x1 } = ctx.outline(box, side, drop.target.split);
  return { kind: 'beside', key: besideKey(box.id, side), ...drop, outline: { x0, x1, y: box.y, height: box.height }, zone: sideZone(box, side) };
}

/** Every place the subject may be dropped on this page, from the same rules as `judgeDrop`. */
export function legalTargets(ctx: DropContext, subject: DropSubject): LegalTarget[] {
  const byId = new Map(ctx.boxes.map((b) => [b.id, b]));
  const targets: LegalTarget[] = [];
  for (let slot = 0; slot <= ctx.order.length; slot++) {
    const spot = slotSpot(ctx, subject, byId, slot);
    if (spot) targets.push(spot);
  }
  for (const box of ctx.boxes) {
    if (besideRule(ctx, subject, box)) continue;
    for (const side of ['left', 'right'] as const) {
      const spot = besideSpot(ctx, box, side);
      if (spot) targets.push(spot);
    }
  }
  return targets;
}

/** The beside drop a target asks for, if it is one. */
export function besideDrop(target: DropTarget | undefined): BesideDrop | undefined {
  return target?.side && target.split ? { id: target.id, side: target.side, first: target.split.first, second: target.split.second } : undefined;
}

/** A section of the page as laid out: from its first box's top to its last box's bottom (content pixels). */
export interface SectionArea {
  key: string;
  top: number;
  bottom: number;
}

/** Every section the page has, in order; a dragged block may go into any of them. */
export function sectionAreas(ctx: DropContext): SectionArea[] {
  const areas = new Map<string, SectionArea>();
  for (const box of ctx.boxes) {
    const key = ctx.section(box.id);
    const area = areas.get(key);
    if (!area) areas.set(key, { key, top: box.y, bottom: box.y + box.height });
    else {
      area.top = Math.min(area.top, box.y);
      area.bottom = Math.max(area.bottom, box.y + box.height);
    }
  }
  return [...areas.values()].sort((a, b) => a.top - b.top);
}
