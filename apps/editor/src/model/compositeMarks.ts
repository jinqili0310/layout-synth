/**
 * What a composite box (SPEC 2.5) draws: positioned text lines, chips and shapes, from the solver's own part
 * layout, so every line is where the model measured it. The canvas (PageBoxes) and a downloaded page (runtime)
 * draw the same marks, and page.css styles them; nothing is left to the browser's own text layout.
 */
import { DEFAULT_FONT, compositeNeed, compositeParts, partLayout, type CompositeBlock, type FontData, type PartBox, type PartGrid } from '@layout-synth/layout';
import { formEntryMarks } from './formMarks';
import { chipBoxes, chipMarks, displayMark, lineMarks, plate, shape, titleMarks, type Ctx, type Mark } from './markHelpers';
import { footerMarks } from './footerMarks';
import { menuLogoMarks } from './logoMarks';
import { navbarMarks } from './navbarMarks';
import { cardMarks, priceMarks } from './surfaceMarks';

export type { Mark } from './markHelpers';

type Parts = ReadonlyMap<string, PartBox>;
const RULE = 3;

function linesOf(c: Ctx, parts: Parts, prefix: string, cls: string): void {
  for (const [role, box] of parts) if (role === prefix || role.startsWith(`${prefix}-`)) lineMarks(c, box, cls);
}

function span(parts: Parts, ...roles: string[]): { top: number; bottom: number } {
  const boxes = roles.flatMap((r) => [...parts].filter(([role]) => role === r || role.startsWith(`${r}-`)).map(([, b]) => b));
  const top = Math.min(...boxes.map((b) => b.top));
  return { top, bottom: Math.max(...boxes.map((b) => b.top + b.height)) };
}

function list(c: Ctx, parts: Parts, numbered: boolean): void {
  [...parts.values()].forEach((box, i) => {
    lineMarks(c, box, 'lc-item');
    if (numbered) c.out.push({ cls: 'lc-numeral', left: 0, top: box.top, width: 1.5 * c.size, height: c.L, text: `${i + 1}.` });
    else shape(c, 'lc-bullet', 0.6 * c.size, box.top + c.L / 2 - 3, 6, 6);
  });
}

function hero(c: Ctx, parts: Parts): void {
  const title = parts.get('title');
  if (title) titleMarks(c, title, 'lc-hero-title');
  linesOf(c, parts, 'text', 'lc-hero-text');
  const buttons = parts.get('buttons');
  if (buttons) chipMarks(c, buttons, (i) => (i === 0 ? 'lc-button lc-button-primary' : 'lc-button'));
}

function chart(c: Ctx, parts: Parts, block: CompositeBlock & { kind: 'chart' }): void {
  linesOf(c, parts, 'title', 'lc-title');
  const plot = parts.get('plot');
  const axis = parts.get('labels');
  if (!plot || !axis) return;
  const max = Math.max(1, ...block.bars.map((b) => b.value));
  const slot = c.width / block.bars.length;
  const room = plot.height - c.L / 2;
  shape(c, 'lc-axis-line', 0, plot.top + plot.height - 1, c.width, 1);
  block.bars.forEach((bar, i) => {
    const h = Math.max(1, Math.round((bar.value / max) * room));
    const tip = `${bar.label}: ${bar.value.toLocaleString('en-US')}`;
    shape(c, 'lc-bar', i * slot + slot * 0.2, plot.top + plot.height - h, slot * 0.6, h, tip);
    c.out.push({ cls: 'lc-axis', left: i * slot, top: axis.top, width: slot, height: c.L, text: bar.label });
  });
}

function stars(c: Ctx, box: PartBox | undefined): void {
  if (!box) return;
  const size = Math.min(1.5 * c.L, c.width / 5.5);
  for (let i = 0; i < 5; i++) shape(c, 'lc-star', i * size * 1.1, box.top + (box.height - size) / 2, size, size);
}

function fieldRow(c: Ctx, top: number): void {
  shape(c, 'lc-field-label-bar', 0, top + c.L * 0.3, Math.min(c.width, 6 * c.size), c.L * 0.4);
  shape(c, 'lc-field', 0, top + c.L * 1.1, c.width, c.L * 1.6);
}

function steps(c: Ctx, parts: Parts): void {
  linesOf(c, parts, 'title', 'lc-title');
  const chips = parts.get('steps');
  if (chips) {
    for (const chip of chipBoxes(c, chips)) {
      const top = chip.top + c.L * 0.2;
      c.out.push({ cls: chip.index === 0 ? 'lc-chip lc-step lc-step-on' : 'lc-chip lc-step', left: chip.left, top, width: chip.width, height: chip.height - c.L * 0.4, text: chip.label });
      c.out.push({ cls: chip.index === 0 ? 'lc-step-number lc-step-on' : 'lc-step-number', left: chip.left + c.size * 0.1, top: top + (chip.height - c.L * 0.4 - c.size * 0.8) / 2, width: c.size * 0.8, height: c.size * 0.8, text: String(chip.index + 1) });
    }
  }
  const fields = parts.get('fields');
  if (fields) for (let i = 0; i < 2; i++) fieldRow(c, fields.top + i * 3 * c.L);
}

function form(c: Ctx, parts: Parts, block: CompositeBlock & { kind: 'form' }): void {
  linesOf(c, parts, 'title', 'lc-title');
  formEntryMarks(c, parts, block);
  const submit = parts.get('submit');
  if (submit) chipMarks(c, submit, () => 'lc-button lc-button-primary');
}

function banner(c: Ctx, parts: Parts, items: readonly string[]): void {
  const box = parts.get('banner');
  if (!box) return;
  const text = items.join('   \u00b7   ');
  shape(c, 'lc-banner', 0, box.top + c.L * 0.15, c.width, box.height - c.L * 0.3);
  const inset = Math.min(c.inset, Math.floor(c.width / 4));
  c.out.push({ cls: 'lc-banner-track', left: inset, top: box.top + (box.height - c.L) / 2, width: c.width - 2 * inset, height: c.L, text: `${text}   \u00b7   ${text}   \u00b7   ` });
}

function drawKind(c: Ctx, parts: Parts): void {
  const { block } = c;
  switch (block.kind) {
    case 'list': return list(c, parts, block.style === 'numbered');
    case 'quote': {
      const { top, bottom } = span(parts, 'text', 'cite');
      shape(c, 'lc-quote-rule', 0.5 * c.size, top, RULE, bottom - top);
      linesOf(c, parts, 'text', 'lc-quote');
      return linesOf(c, parts, 'cite', 'lc-muted');
    }
    case 'qa':
      linesOf(c, parts, 'question', 'lc-title');
      return linesOf(c, parts, 'answer', 'lc-muted');
    case 'divider': return shape(c, 'lc-divider', 0, c.L / 2, c.width, 1);
    case 'buttons': {
      const box = parts.get('buttons');
      return box && chipMarks(c, box, (i) => (i === 0 ? 'lc-button lc-button-primary' : 'lc-button'));
    }
    case 'menu': {
      const box = parts.get('menu');
      const start = c.out.length;
      if (box?.part.kind === 'bar') navbarMarks(c, box);
      else if (box) chipMarks(c, box, (i) => (i === 0 ? 'lc-brand' : 'lc-link'));
      menuLogoMarks(c, start, block.logo);
      return plate(c, 'lc-divider', 0, c.height - 1, c.width, 1);
    }
    case 'card': return cardMarks(c, parts, block.icon);
    case 'number': {
      shape(c, 'lc-rule', 0, 0, Math.min(c.width, 3 * c.L), RULE);
      const value = parts.get('value');
      if (value) displayMark(c, value, 'lc-big');
      return linesOf(c, parts, 'label', 'lc-muted');
    }
    case 'price': return priceMarks(c, parts, (box, cls) => displayMark(c, box, cls));
    case 'chart': return chart(c, parts, block);
    case 'rating':
      linesOf(c, parts, 'question', 'lc-title');
      return stars(c, parts.get('stars'));
    case 'steps': return steps(c, parts);
    case 'form': return form(c, parts, block);
    case 'footer': return footerMarks(c, parts, block);
    case 'banner': return banner(c, parts, block.items);
    case 'hero': return hero(c, parts);
  }
}

export interface MarkFonts {
  body: FontData;
  display: FontData;
}

/** Where a composite box sits: centred in its row (SPEC 5.1), and the tier's grid, which only a footer's columns read (2.5). */
export interface MarkPlace {
  centre?: boolean;
  grid?: PartGrid;
  /** The tier's inset (SPEC 3.8), for surfaces drawn inside the box. */
  inset?: number;
}

/**
 * Marks of a composite block in a box of this size (font size `size`, line height `L`). In a centred row
 * (SPEC 5.1) the content starts `floorDiv(H - need, 2)` down; plates stay on the whole box.
 */
export function compositeMarks(block: CompositeBlock, size: number, L: number, width: number, height: number, fonts: MarkFonts = { body: DEFAULT_FONT, display: DEFAULT_FONT }, place: MarkPlace = {}): Mark[] {
  const list = compositeParts(block, fonts.body, fonts.display);
  const parts = new Map(partLayout(list, size, L, width, place.grid).map((box) => [box.part.role, box]));
  const c: Ctx = { block, size, L, width, height, inset: place.inset ?? 0, out: [] };
  drawKind(c, parts);
  const dy = place.centre ? Math.floor((height - compositeNeed(list, size, L, width, place.grid)) / 2) : 0;
  return dy <= 0 ? c.out : c.out.map((mark) => (mark.plate ? mark : { ...mark, top: mark.top + dy }));
}
