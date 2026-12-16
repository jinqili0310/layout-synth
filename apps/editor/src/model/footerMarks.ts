/**
 * The marks of a footer (SPEC 2.5 footer and "Footer arrangements"): its section is its surface, so it draws no
 * panel. Columns sit where the solver put them on the grid; a centred footer centres each line and each row of
 * chips; a row footer draws its brand, links and icons as one run of chips. Every link and icon names its target
 * in `item`: the menu links first, then the Help links, then the social icons (export/targets.ts, Preview).
 */
import type { CompositeBlock, PartBox } from '@layout-synth/layout';
import { isSocialKind, SOCIAL_NAMES } from './footerSocial';
import { chipBoxes, lineMarks, shape, type Ctx } from './markHelpers';

type Parts = ReadonlyMap<string, PartBox>;
type Footer = Extract<CompositeBlock, { kind: 'footer' }>;
type Column = NonNullable<PartBox['columns']>[number];

const LINE_CLASS: Readonly<Record<string, string>> = {
  brand: 'lc-title lc-footer-brand', tagline: 'lc-title lc-footer-tagline', text: 'lc-muted', 'link-title': 'lc-title lc-footer-head', 'help-title': 'lc-title lc-footer-head',
};

const MARK_SHAPES = ['round', 'square', 'arch', 'leaf'] as const;

/** The brand mark's shape: picked by the brand's letters, so the same name always draws the same mark. */
export function markShape(brand: string): (typeof MARK_SHAPES)[number] {
  let sum = 0;
  for (const ch of brand) sum = (sum * 31 + (ch.codePointAt(0) ?? 0)) % 9973;
  return MARK_SHAPES[sum % MARK_SHAPES.length] ?? 'round';
}

/** The brand's initial: its first letter or digit, in capitals. */
export function markInitial(brand: string): string {
  return (/[\p{L}\p{N}]/u.exec(brand)?.[0] ?? '').toUpperCase();
}

function brandMark(c: Ctx, brand: string, left: number, top: number, side: number): void {
  c.out.push({ cls: `lc-mark lc-mark-${markShape(brand)}`, left, top, width: side, height: side, text: markInitial(brand), size: Math.round(side * 0.55), lineHeight: side });
}

/** Which footer link a role draws: menu links first, then Help links; undefined for any other part. */
function linkIndex(role: string, links: number): number | undefined {
  const [name, index] = role.split('-');
  if (index === undefined || index === 'title') return undefined;
  if (name === 'link') return Number(index);
  return name === 'help' ? links + Number(index) : undefined;
}

function lineClass(role: string): string {
  return LINE_CLASS[role] ?? 'lc-muted';
}

/** A part's lines, each link line naming its link; `extra` is added to every line's class. */
function partLines(c: Ctx, box: PartBox, block: Footer, extra = ''): void {
  const item = linkIndex(box.part.role, block.links.length);
  const before = c.out.length;
  lineMarks(c, box, `${item === undefined ? lineClass(box.part.role) : 'lc-footer-link'}${extra}`);
  if (item !== undefined) for (const mark of c.out.slice(before)) mark.item = item;
}

function socialMark(c: Ctx, block: Footer, kind: string, index: number, chip: { left: number; top: number; width: number; height: number }): void {
  const item = block.links.length + (block.help?.length ?? 0) + index;
  c.out.push({ cls: `lc-social lc-social-${kind}`, left: chip.left, top: chip.top, width: chip.width, height: chip.height, tip: isSocialKind(kind) ? SOCIAL_NAMES[kind] : kind, item });
}

/** Each line of chips moved right by `shift(lineWidth)`. */
function shiftedChips(c: Ctx, box: PartBox, shift: (lineWidth: number) => number) {
  const chips = chipBoxes(c, box);
  const ends = new Map<number, number>();
  for (const chip of chips) ends.set(chip.top, Math.max(ends.get(chip.top) ?? 0, chip.left + chip.width));
  return chips.map((chip) => ({ ...chip, left: chip.left + shift(ends.get(chip.top) ?? 0) }));
}

function iconMarks(c: Ctx, box: PartBox | undefined, block: Footer, centre: boolean): void {
  if (!box) return;
  const social = block.social ?? [];
  for (const chip of shiftedChips(c, box, (w) => (centre ? Math.floor((c.width - w) / 2) : 0))) socialMark(c, block, social[chip.index] ?? '', chip.index, chip);
}

function columnMarks(c: Ctx, column: Column, top: number, block: Footer): void {
  const inner: Ctx = { ...c, width: column.width, out: [] };
  for (const box of column.boxes) {
    if (box.part.role === 'social') iconMarks(inner, box, block, false);
    else partLines(inner, box, block);
    if (box.part.role === 'brand' && block.mark && block.brand) brandMark(inner, block.brand, 0, box.top, c.L);
  }
  for (const mark of inner.out) c.out.push({ ...mark, left: mark.left + column.left, top: mark.top + top + column.top });
}

function noteMarks(c: Ctx, parts: Parts, block: Footer, extra = ''): void {
  const rule = parts.get('rule');
  if (rule) shape(c, 'lc-divider', 0, rule.top + Math.floor(rule.height / 2), c.width, 1);
  const note = parts.get('note');
  if (note) partLines(c, note, block, ` lc-footer-note${extra}`);
}

function columnsMarks(c: Ctx, parts: Parts, block: Footer): void {
  const columns = parts.get('columns');
  for (const column of columns?.columns ?? []) columnMarks(c, column, columns?.top ?? 0, block);
  noteMarks(c, parts, block);
}

function centredMarks(c: Ctx, parts: Parts, block: Footer): void {
  const mark = parts.get('mark');
  if (mark && block.brand) brandMark(c, block.brand, Math.floor((c.width - 2 * c.L) / 2), mark.top, 2 * c.L);
  for (const [role, box] of parts) {
    if (box.part.kind === 'lines' && role !== 'note') partLines(c, box, block, ' lc-centre');
  }
  const links = parts.get('links');
  if (links) {
    for (const chip of shiftedChips(c, links, (w) => Math.floor((c.width - w) / 2))) {
      c.out.push({ cls: 'lc-chip lc-footer-link', left: chip.left, top: chip.top, width: chip.width, height: chip.height, text: chip.label, item: chip.index });
    }
  }
  iconMarks(c, parts.get('social'), block, true);
  noteMarks(c, parts, block, ' lc-centre');
}

function rowMarks(c: Ctx, parts: Parts, block: Footer): void {
  const row = parts.get('row');
  if (!row) return noteMarks(c, parts, block);
  const brand = block.brand === undefined ? 0 : 1;
  const linkCount = block.links.length + (block.help?.length ?? 0);
  for (const chip of chipBoxes(c, row)) {
    const i = chip.index - brand;
    if (i < 0) {
      const markWidth = block.mark ? 2 * c.size : 0;
      if (block.mark && block.brand) brandMark(c, block.brand, chip.left, chip.top, c.L);
      c.out.push({ cls: 'lc-chip lc-brand lc-footer-brand', left: chip.left + markWidth, top: chip.top, width: chip.width - markWidth, height: chip.height, text: chip.label });
    } else if (i < linkCount) c.out.push({ cls: 'lc-chip lc-footer-link', left: chip.left, top: chip.top, width: chip.width, height: chip.height, text: chip.label, item: i });
    else socialMark(c, block, chip.label, i - linkCount, chip);
  }
  noteMarks(c, parts, block);
}

export function footerMarks(c: Ctx, parts: Parts, block: Footer): void {
  if (block.arrangement === 'centred') return centredMarks(c, parts, block);
  if (block.arrangement === 'row') return rowMarks(c, parts, block);
  return columnsMarks(c, parts, block);
}
