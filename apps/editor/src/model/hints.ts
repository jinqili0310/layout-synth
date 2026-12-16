/**
 * Layout hints as the editor sets them (SPEC 2.6): "+" on a block's right edge asks for it to sit beside the
 * block before, dragging its side asks for a width in twelfths, and "Try another layout" picks the next cost
 * profile. The solver still decides; these only change its costs.
 */
import { solveAt, type LayoutPage } from '@layout-synth/layout';
import type { DocBlock, EditorDoc } from './doc';
import { standsAlone } from './dropRules';
import { withoutUndefined } from './edits';

export const SPAN_COLUMNS = 12;
export const VARIANTS = 4;
/** Above this many blocks "Try another layout" takes the next variant without solving to compare. */
const COMPARE_MAX_BLOCKS = 400;

/** Headings, menu bars and footers take a full-lane row of their own, whatever their hints (SPEC 3.3). */
export function canHint(block: DocBlock): boolean {
  return !standsAlone(block.kind);
}

export function setBeside(block: DocBlock, beside: boolean): DocBlock {
  if (block.kind === 'heading') return block;
  return withoutUndefined({ ...block, beside: beside ? true : undefined });
}

export function setSpan(block: DocBlock, span: number | undefined): DocBlock {
  if (block.kind === 'heading') return block;
  const clean = span === undefined ? undefined : Math.min(SPAN_COLUMNS, Math.max(1, Math.round(span)));
  return withoutUndefined({ ...block, span: clean });
}

/** The span a box dragged to `width` page pixels asks for: its share of the content width, in twelfths. */
export function spanFromWidth(width: number, contentWidth: number): number {
  if (contentWidth <= 0) return SPAN_COLUMNS;
  return Math.min(SPAN_COLUMNS, Math.max(1, Math.round((width / contentWidth) * SPAN_COLUMNS)));
}

/** A hint read from storage, kept only when it is in range (an out-of-range hint would make the block invalid). */
export function cleanHints(block: DocBlock): DocBlock {
  const variant = typeof block.variant === 'number' && Number.isInteger(block.variant) && block.variant > 0 && block.variant < VARIANTS ? block.variant : undefined;
  if (block.kind === 'heading') return variant === block.variant ? block : withoutUndefined({ ...block, variant });
  const beside = block.beside === true ? true : undefined;
  const span = typeof block.span === 'number' && Number.isInteger(block.span) && block.span >= 1 && block.span <= SPAN_COLUMNS ? block.span : undefined;
  const same = beside === block.beside && span === block.span && variant === block.variant;
  const cleaned = same ? block : withoutUndefined({ ...block, beside, span, variant });
  return cleaned.kind === 'image' ? cleanDecor(cleaned) : cleaned;
}

/** An image's bleed and slant choices: booleans or absent (SPEC 2.8); its caption: a string or absent. */
function cleanDecor(block: DocBlock & { kind: 'image' }): DocBlock {
  const bleed = typeof block.bleed === 'boolean' ? block.bleed : undefined;
  const slant = typeof block.slant === 'boolean' ? block.slant : undefined;
  const caption = typeof block.caption === 'string' ? block.caption : undefined;
  return bleed === block.bleed && slant === block.slant && caption === block.caption ? block : withoutUndefined({ ...block, bleed, slant, caption });
}

function signature(page: LayoutPage, w: number): string {
  return solveAt(page, w).rows.map((row) => `${row.lane}${row.split ?? ''}:${row.boxes.map((b) => `${b.block}/${b.col}/${b.span}`).join(',')}`).join('|');
}

/**
 * The next variant whose layout at width `w` differs from the current one (in variant order, so the same page
 * always gives the same sequence); the next variant when none differs or the page is too big to compare.
 */
export function anotherVariant(page: LayoutPage, w: number): number {
  const current = page.variant ?? 0;
  const next = (current + 1) % VARIANTS;
  if (page.blocks.length === 0 || page.blocks.length > COMPARE_MAX_BLOCKS) return next;
  const now = signature(page, w);
  for (let k = 1; k < VARIANTS; k++) {
    const variant = (current + k) % VARIANTS;
    if (signature({ ...page, variant }, w) !== now) return variant;
  }
  return next;
}

export function setVariant(doc: EditorDoc, variant: number): EditorDoc {
  const next: EditorDoc = { ...doc };
  if (variant === 0) delete next.variant;
  else next.variant = variant;
  return next;
}

/** A drop on the left or right quarter of a block: the dropped block sits beside it, split at a snapped edge. */
export interface BesideDrop {
  id: string;
  side: 'left' | 'right';
  /** Span hints (twelfths) of the first and the second box of the pair. */
  first: number;
  second: number;
}

/**
 * Puts `block` (moved, or new) beside the drop's block as one edit: on the right it follows that block and asks
 * to sit beside it; on the left it goes before, and that block asks to sit beside it. Both get the span hints of
 * the snapped split. A heading can't take hints (SPEC 2.6), so it is only moved.
 */
export function placeBeside(doc: EditorDoc, block: DocBlock, drop: BesideDrop): EditorDoc {
  if (block.id === drop.id) return doc;
  const rest = doc.blocks.filter((b) => b.id !== block.id);
  const at = rest.findIndex((b) => b.id === drop.id);
  const target = rest[at];
  if (!target) return doc;
  const hinted = block.kind !== 'heading' && target.kind !== 'heading';
  const [left, right] = drop.side === 'right' ? [target, block] : [block, target];
  const first = hinted ? setSpan(left, drop.first) : left;
  const second = hinted ? setBeside(setSpan(right, drop.second), true) : right;
  return { ...doc, blocks: [...rest.slice(0, at), first, second, ...rest.slice(at + 1)] };
}

function withVariant(page: LayoutPage, ids: ReadonlySet<string>, variant: number): LayoutPage {
  return { ...page, blocks: page.blocks.map((b) => (ids.has(b.id) ? { ...b, variant } : b)) };
}

/**
 * A section's "Try another layout": the first following variant (in order, so the same section always gives the
 * same sequence) that, given to every block of the section, changes the layout at width `w`. A block's variant
 * only changes the rows it starts (SPEC 2.6), so the rest of the page keeps its profile. Undefined when no variant
 * changes anything or the page is too big to compare.
 */
export function anotherSectionVariant(page: LayoutPage, ids: ReadonlySet<string>, w: number): number | undefined {
  const first = page.blocks.find((b) => ids.has(b.id));
  if (!first || page.blocks.length > COMPARE_MAX_BLOCKS) return undefined;
  const current = first.variant ?? page.variant ?? 0;
  const now = signature(page, w);
  for (let k = 1; k < VARIANTS; k++) {
    const variant = (current + k) % VARIANTS;
    if (signature(withVariant(page, ids, variant), w) !== now) return variant;
  }
  return undefined;
}

/** Gives every block of a section this variant; the page's own variant is written as absent. */
export function setSectionVariant(doc: EditorDoc, ids: ReadonlySet<string>, variant: number): EditorDoc {
  const own = variant === (doc.variant ?? 0) ? undefined : variant;
  return { ...doc, blocks: doc.blocks.map((b) => (ids.has(b.id) ? withoutUndefined({ ...b, variant: own }) : b)) };
}
