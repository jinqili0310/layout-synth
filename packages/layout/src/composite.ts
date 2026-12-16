/**
 * Composite blocks (SPEC 2.5): each kind is a stack of parts measured with the text model of SPEC 4, so a
 * box's height need is exact. The renderer uses `partLayout` to draw the same lines the model counts.
 */
import { LIMITS, UNITS_PER_EM, pair } from './data';
import { DEFAULT_FONT, type FontData } from './fonts';
import { footerParts } from './footer';
import { barLines, logoUnits, type BarPart } from './navbar';
import { breakLines, countLines, measureText, wordAdvance, type MeasuredText } from './text';
import type { Block, FormBlock, TextBlock, HeadingBlock, ImageBlock } from './types.generated';

export type CompositeBlock = Exclude<Block, TextBlock | HeadingBlock | ImageBlock>;
export type CompositeKind = CompositeBlock['kind'];

export const COMPOSITE_KINDS: readonly CompositeKind[] = [
  'list', 'quote', 'qa', 'divider', 'buttons', 'menu', 'card', 'number', 'price', 'chart', 'rating', 'steps', 'form', 'footer', 'banner', 'hero',
];

export function isComposite(block: Block): block is CompositeBlock {
  return block.kind !== 'text' && block.kind !== 'heading' && block.kind !== 'image';
}

/** One part of a composite box; `role` names the field it draws, for renderers. */
export type Part =
  | { kind: 'lines'; role: string; text: MeasuredText; inset: number }
  /** Text at twice the size and line height, measured in the page's display font. */
  | { kind: 'title'; role: string; text: MeasuredText; inset: number }
  | { kind: 'chips'; role: string; labels: readonly string[]; units: Int32Array; pad: number }
  | { kind: 'display'; role: string; advance: number; inset: number }
  | { kind: 'space'; role: string; lines: number }
  | { kind: 'plot'; role: string }
  | { kind: 'columns'; role: string; columns: readonly (readonly Part[])[] }
  /** A menu bar's brand and links placed by an arrangement (navbar.ts). */
  | BarPart;

/** The grid a box sits on: the tier's column count and gutter (only `columns` parts read it, SPEC 2.5). */
export interface PartGrid {
  columns: number;
  gutter: number;
}

const space = (role: string, count: number): Part => ({ kind: 'space', role, lines: count });

/** Part builders measuring in the page's body font, and titles in its display font (SPEC 2.7). */
function builders(font: FontData, displayFont: FontData) {
  const title = (role: string, text: string, inset: number): Part => ({ kind: 'title', role, text: measureText(text, displayFont), inset });
  const lines = (role: string, text: string, inset: number): Part => ({ kind: 'lines', role, text: measureText(text, font), inset });
  const display = (role: string, word: string, inset: number): Part => ({ kind: 'display', role, advance: wordAdvance(word, font), inset });
  const chips = (role: string, labels: readonly string[], pad: number): Part => {
    const units = Int32Array.from(labels, (label) => measureText(label, font).units + 2 * pad * UNITS_PER_EM);
    return { kind: 'chips', role, labels, units, pad };
  };
  const optional = (role: string, text: string | undefined, inset: number): Part[] => (text === undefined ? [] : [lines(role, text, inset)]);
  return { title, lines, display, chips, optional };
}

type Builders = ReturnType<typeof builders>;

/** `bar(F)`: the brand's and links' advances in the body font (SPEC 2.5 "Menu bar arrangements"). */
function bar(block: Extract<CompositeBlock, { kind: 'menu' }>, font: FontData): Part {
  const labels = [block.brand, ...block.links];
  const links = Int32Array.from(block.links, (link) => measureText(link, font).units);
  return { kind: 'bar', role: 'menu', arrangement: block.arrangement ?? 'split', labels, brand: measureText(block.brand, font).units + logoUnits(block.logo), links };
}

/** `chips([brand, ...links], 0)`, the brand's unit widened by its logo. */
function menuChips(block: Extract<CompositeBlock, { kind: 'menu' }>, chips: Builders['chips']): Part {
  const part = chips('menu', [block.brand, ...block.links], 0);
  if (part.kind === 'chips' && block.logo !== undefined) part.units[0] = (part.units[0] ?? 0) + logoUnits(block.logo);
  return part;
}

function priceParts(block: Extract<CompositeBlock, { kind: 'price' }>, { lines, display, optional }: Builders): Part[] {
  const features = block.features.map((f, i) => lines(`feature-${i}`, f, 4));
  return [
    space('pad', 1), lines('plan', block.plan, 3), display('amount', block.amount, 3), ...optional('period', block.period, 3),
    ...(features.length > 0 ? [space('rule', 1)] : []), ...features, space('pad', 1),
  ];
}

type Lines = (role: string, text: string, inset: number) => Part;
type Chips = (role: string, labels: readonly string[], pad: number) => Part;

/** A form's entries (SPEC 2.5, Forms): a label is `space(3)`; a field its label, help and control; a section a band and a title. */
function formEntryParts(block: FormBlock, lines: Lines, chips: Chips): Part[] {
  return block.fields.flatMap((entry, i): Part[] => {
    if (typeof entry === 'string') return [space(`field-${i}`, 3)];
    if ('section' in entry) return [space(`band-${entry.id}`, 1), lines(`section-${entry.id}`, entry.section, 0)];
    const { id, type } = entry;
    const head = [lines(`label-${id}`, entry.required === true ? `${entry.label} *` : entry.label, 0)];
    if (entry.help !== undefined) head.push(lines(`help-${id}`, entry.help, 0));
    if (type === 'radio' || type === 'checkboxes') return [...head, ...(entry.options ?? []).map((o, k) => lines(`option-${id}-${k}`, o, 2))];
    if (type === 'yesno') return [...head, chips(`control-${id}`, ['Yes', 'No'], 1)];
    return [...head, space(`control-${id}`, type === 'long' ? 4 : 2)];
  });
}

/** The parts of SPEC 2.5's table, top to bottom, measured in the body `font` (titles in `displayFont`). */
export function compositeParts(block: CompositeBlock, font: FontData = DEFAULT_FONT, displayFont: FontData = font): Part[] {
  const b = builders(font, displayFont);
  const { title, lines, display, chips, optional } = b;
  switch (block.kind) {
    case 'list': return block.items.map((item, i) => lines(`item-${i}`, item, 2));
    case 'quote': return [lines('text', block.text, 2), ...optional('cite', block.cite, 2)];
    case 'qa': return [lines('question', block.question, 0), lines('answer', block.answer, 0)];
    case 'divider': return [space('rule', 1)];
    case 'buttons': return [chips('buttons', block.labels, 1)];
    case 'menu': return [block.arrangement === undefined ? menuChips(block, chips) : bar(block, font), space('pad', 1)];
    case 'card': return [space('pad', 1), lines('title', block.title, block.icon ? 5 : 3), lines('text', block.text, 3), space('pad', 1)];
    case 'number': return [lines('label', block.label, 0), display('value', block.value, 0)];
    case 'price': return priceParts(block, b);
    case 'chart': return [lines('title', block.title, 0), { kind: 'plot', role: 'plot' }, space('labels', 1)];
    case 'rating': return [lines('question', block.question, 0), space('stars', 2)];
    case 'steps': return [...optional('title', block.title, 0), chips('steps', block.steps, 1), space('fields', 6)];
    case 'form': return [lines('title', block.title, 0), ...formEntryParts(block, lines, chips), chips('submit', [block.submit], 1)];
    case 'footer': return footerParts(block, b);
    case 'banner': return [space('banner', 2)];
    case 'hero': return [title('title', block.title, 0), ...optional('text', block.text, 0), space('pad', 1), chips('buttons', block.labels, 1)];
  }
}

/**
 * The first baseline offset `beta` in half lines (SPEC 2.5 "First baseline"), or -1 when the parts draw no
 * text before a display or plot part, or none at all.
 */
export function firstBaseline(parts: readonly Part[]): number {
  let beta = 0;
  for (const part of parts) {
    if (part.kind === 'space') beta += 2 * part.lines;
    else if (part.kind === 'lines' || part.kind === 'columns' || part.kind === 'bar') return beta;
    else if (part.kind === 'title') return -1;
    else if (part.kind === 'chips') {
      if (part.units.length > 0) return beta + part.pad;
    } else return -1;
  }
  return -1;
}

const [PLOT_MIN, PLOT_MAX] = pair(LIMITS.composite.plotLines, 'limits composite.plotLines');

/** Plot height in lines at box width `width` (SPEC 2.5 `plot`). */
export function plotLines(width: number, lineHeight: number): number {
  return Math.min(PLOT_MAX, Math.max(PLOT_MIN, Math.floor(width / (LIMITS.composite.plotWidthLines * lineHeight))));
}

/** Greedy first fit of units with `gap` between them (SPEC 4.3 with chips' unit and gap): line starts. */
export function breakChips(units: Int32Array, size: number, width: number): { starts: number[]; overflow: boolean } {
  const limit = (width - 1) * UNITS_PER_EM;
  const starts = units.length > 0 ? [0] : [];
  let current = units[0] ?? 0;
  let overflow = current * size > limit;
  for (let i = 1; i < units.length; i++) {
    const unit = units[i] ?? 0;
    if (unit * size > limit) overflow = true;
    const extended = current + UNITS_PER_EM + unit;
    if (extended * size <= limit) current = extended;
    else {
      starts.push(i);
      current = unit;
    }
  }
  return { starts, overflow };
}

/** Left offset and width of each of a footer's three columns in a box of `width` on the grid, or undefined when stacked (SPEC 2.5). */
export function columnSlots(width: number, grid: PartGrid | undefined): { left: number; width: number }[] | undefined {
  if (!grid || grid.columns < 8) return undefined;
  const { columns: n, gutter: g } = grid;
  const shared = width - (n - 1) * g;
  const start = (i: number): number => i * g + Math.floor((i * shared) / n);
  const end = (i: number): number => i * g + Math.floor(((i + 1) * shared) / n);
  return [[0, n / 2], [n / 2, (3 * n) / 4], [(3 * n) / 4, n]].map(([a = 0, z = 0]) => ({ left: start(a), width: end(z - 1) - start(a) }));
}

/** Where each column of a `columns` part goes: side by side on the grid when every column fits, else stacked. */
function placeColumns(part: Extract<Part, { kind: 'columns' }>, size: number, lineHeight: number, width: number, grid: PartGrid | undefined): { left: number; top: number; width: number; height: number }[] | undefined {
  const slots = columnSlots(width, grid);
  if (slots) {
    const placed = part.columns.map((column, i) => {
      const slot = slots[i] ?? { left: 0, width };
      return { left: slot.left, top: 0, width: slot.width, height: compositeNeed(column, size, lineHeight, slot.width) };
    });
    if (placed.every((p) => p.height >= 0)) return placed;
  }
  let top = 0;
  const stacked = [];
  for (const column of part.columns) {
    const height = column.length === 0 ? 0 : compositeNeed(column, size, lineHeight, width);
    if (height < 0) return undefined;
    if (height > 0 && top > 0) top += lineHeight;
    stacked.push({ left: 0, top, width, height });
    top += height;
  }
  return stacked;
}

/** Height of one part at box width `width`, or -1 when it overflows. */
export function partHeight(part: Part, size: number, lineHeight: number, width: number, grid?: PartGrid): number {
  switch (part.kind) {
    case 'lines': {
      const counted = countLines(part.text, size, width - part.inset * size);
      return counted.overflow ? -1 : counted.lines * lineHeight;
    }
    case 'title': {
      const counted = countLines(part.text, 2 * size, width - part.inset * size);
      return counted.overflow ? -1 : counted.lines * 2 * lineHeight;
    }
    case 'chips': {
      const { starts, overflow } = breakChips(part.units, size, width);
      return overflow ? -1 : starts.length * (part.pad + 1) * lineHeight;
    }
    case 'display': return 2 * part.advance * size > (width - part.inset * size - 1) * UNITS_PER_EM ? -1 : 2 * lineHeight;
    case 'space': return part.lines * lineHeight;
    case 'bar': {
      const lines = barLines(part, size, width);
      return lines < 0 ? -1 : lines * lineHeight;
    }
    case 'plot': return plotLines(width, lineHeight) * lineHeight;
    case 'columns': {
      const placed = placeColumns(part, size, lineHeight, width, grid);
      return placed ? Math.max(0, ...placed.map((p) => p.top + p.height)) : -1;
    }
  }
}

/** The box's need (SPEC 2.5), or -1 when a part overflows. */
export function compositeNeed(parts: readonly Part[], size: number, lineHeight: number, width: number, grid?: PartGrid): number {
  let need = 0;
  for (const part of parts) {
    const height = partHeight(part, size, lineHeight, width, grid);
    if (height < 0) return -1;
    need += height;
  }
  return need;
}

/** Where each part sits in its box and how its text breaks: what a renderer draws (SPEC 2.5 and 4.4). */
export interface PartBox {
  part: Part;
  top: number;
  height: number;
  /** First word (lines) or first label (chips) of each line. */
  starts: number[];
  /** A `columns` part's columns: offsets from the part's top left, width, and their own parts. */
  columns?: { left: number; top: number; width: number; boxes: PartBox[] }[];
}

export function partLayout(parts: readonly Part[], size: number, lineHeight: number, width: number, grid?: PartGrid): PartBox[] {
  let top = 0;
  return parts.map((part) => {
    const height = Math.max(0, partHeight(part, size, lineHeight, width, grid));
    let starts: number[] = [];
    if (part.kind === 'lines') starts = breakLines(part.text, size, width - part.inset * size);
    if (part.kind === 'title') starts = breakLines(part.text, 2 * size, width - part.inset * size);
    if (part.kind === 'chips') starts = breakChips(part.units, size, width).starts;
    const box: PartBox = { part, top, height, starts };
    if (part.kind === 'columns') {
      box.columns = (placeColumns(part, size, lineHeight, width, grid) ?? []).map((p, i) => ({ ...p, boxes: partLayout(part.columns[i] ?? [], size, lineHeight, p.width) }));
    }
    top += height;
    return box;
  });
}
