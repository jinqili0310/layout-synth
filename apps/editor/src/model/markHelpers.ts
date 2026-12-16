/** Building blocks of compositeMarks.ts: text lines, chips, display words and shapes placed from a part layout. */
import type { CompositeBlock, PartBox } from '@layout-synth/layout';
import fontMetrics from '../../../../docs/layout/data/font-metrics.json';
import { formRoleText } from './formRoles';

const UNITS_PER_EM = fontMetrics.unitsPerEm;

export interface Mark {
  cls: string;
  left: number;
  top: number;
  width: number;
  height: number;
  text?: string;
  /** Font size and line height when not the box's own (display words). */
  size?: number;
  lineHeight?: number;
  /** Hover text (chart bars). */
  tip?: string;
  /** The form field a control mark belongs to, and the option it stands for (forms). */
  field?: string;
  option?: string;
  /** On the first line of a form entry's label or section title: the entry's id (for the canvas badge). */
  entry?: string;
  /** Drawn on the whole box (a card's plate, a footer's band): it stays put when a centred row moves the content. */
  plate?: boolean;
  /** Which link of a footer the mark draws (its menu links first, then its Help links), for Preview. */
  item?: number;
}

export interface Ctx {
  block: CompositeBlock;
  size: number;
  L: number;
  width: number;
  height: number;
  /** The tier's inset (SPEC 3.8): how far a moving banner's track stays in from the strip's ends. */
  inset: number;
  out: Mark[];
}

/** The text a part with this role draws. */
const LISTS: Readonly<Record<string, string>> = { item: 'items', feature: 'features', link: 'links', help: 'help', contact: 'contact' };
const TITLES: Readonly<Record<string, string>> = { 'link-title': 'linksTitle', 'help-title': 'helpTitle' };

export function roleText(block: CompositeBlock, role: string): string {
  if (block.kind === 'form') return formRoleText(block, role);
  const record = block as unknown as Record<string, unknown>;
  const titled = TITLES[role];
  if (titled !== undefined) return typeof record[titled] === 'string' ? String(record[titled]) : '';
  const [name = '', index = ''] = role.split('-');
  const key = LISTS[name];
  const list = key === undefined ? undefined : record[key];
  if (Array.isArray(list)) return String(list[Number(index)] ?? '');
  const value = record[name];
  return typeof value === 'string' ? value : '';
}

/** The padding of a surface's sides (SPEC 2.5 "Surfaces"), in em: its lines end this far from the right edge. */
export const SURFACE_PAD = 1.5;

/**
 * Left edge of an inset part's lines: lists and quotes keep the inset as a left gutter; a surface (card, price)
 * keeps `SURFACE_PAD` em on the right, so the rest of the inset is on the left; the rest pad both sides alike.
 */
function insetLeft(c: Ctx, inset: number): number {
  if (inset === 0) return 0;
  if (c.block.kind === 'footer') return inset * c.size; // the brand, after its mark
  if (c.block.kind === 'card' || c.block.kind === 'price') return (inset - SURFACE_PAD) * c.size;
  return c.block.kind === 'list' || c.block.kind === 'quote' ? inset * c.size : (inset / 2) * c.size;
}

export function lineMarks(c: Ctx, box: PartBox, cls: string): void {
  if (box.part.kind !== 'lines') return;
  const words = roleText(c.block, box.part.role).split(' ');
  const left = insetLeft(c, box.part.inset);
  const width = c.width - box.part.inset * c.size;
  box.starts.forEach((start, i) => {
    const text = words.slice(start, box.starts[i + 1] ?? words.length).join(' ');
    c.out.push({ cls: `lc-line ${cls}`, left, top: box.top + i * c.L, width, height: c.L, text });
  });
}

/** Chips of one part: each label's box, line by line (SPEC 2.5 `chips`: unit width, 1 em gap). */
export function chipBoxes(c: Ctx, box: PartBox): { label: string; left: number; top: number; width: number; height: number; index: number }[] {
  if (box.part.kind !== 'chips') return [];
  const { labels, units, pad } = box.part;
  const em = c.size;
  const chipHeight = (pad + 1) * c.L;
  const out = [];
  let line = -1;
  let x = 0;
  for (let i = 0; i < labels.length; i++) {
    if (box.starts[line + 1] === i) {
      line += 1;
      x = 0;
    }
    const w = ((units[i] ?? 0) * em) / UNITS_PER_EM;
    out.push({ label: labels[i] ?? '', left: x, top: box.top + line * chipHeight, width: w, height: chipHeight, index: i });
    x += w + em;
  }
  return out;
}

export function chipMarks(c: Ctx, box: PartBox, cls: (index: number) => string): void {
  for (const chip of chipBoxes(c, box)) {
    c.out.push({ cls: `lc-chip ${cls(chip.index)}`, left: chip.left, top: chip.top, width: chip.width, height: chip.height, text: chip.label });
  }
}

/** A title part (SPEC 2.5 `title`): its lines at twice the size and line height, in the page's display font. */
export function titleMarks(c: Ctx, box: PartBox, cls: string): void {
  if (box.part.kind !== 'title') return;
  const words = roleText(c.block, box.part.role).split(' ');
  box.starts.forEach((start, i) => {
    const text = words.slice(start, box.starts[i + 1] ?? words.length).join(' ');
    c.out.push({ cls: `lc-line ${cls}`, left: 0, top: box.top + i * 2 * c.L, width: c.width, height: 2 * c.L, text, size: 2 * c.size, lineHeight: 2 * c.L });
  });
}

export function displayMark(c: Ctx, box: PartBox, cls: string): void {
  if (box.part.kind !== 'display') return;
  const left = insetLeft(c, box.part.inset);
  c.out.push({ cls: `lc-display ${cls}`, left, top: box.top, width: c.width - box.part.inset * c.size, height: 2 * c.L, text: roleText(c.block, box.part.role), size: 2 * c.size, lineHeight: 2 * c.L });
}

export function shape(c: Ctx, cls: string, left: number, top: number, width: number, height: number, tip?: string): void {
  c.out.push(tip === undefined ? { cls, left, top, width, height } : { cls, left, top, width, height, tip });
}

export function plate(c: Ctx, cls: string, left: number, top: number, width: number, height: number): void {
  c.out.push({ cls, left, top, width, height, plate: true });
}

/** Inline style of a mark inside its box, in px (shared by the canvas and the downloaded page). */
export function markStyle(mark: Mark): Record<string, string> {
  const style: Record<string, string> = {
    left: `${mark.left}px`,
    top: `${mark.top}px`,
    width: `${mark.width}px`,
    height: `${mark.height}px`,
  };
  if (mark.size !== undefined) style.fontSize = `${mark.size}px`;
  if (mark.lineHeight !== undefined) style.lineHeight = `${mark.lineHeight}px`;
  return style;
}
