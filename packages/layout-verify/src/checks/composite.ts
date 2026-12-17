/**
 * Height need of the composite blocks of SPEC 2.5, computed from the spec's parts table with the
 * verifier's own text measurement. A part is a function from box width to its height in lines.
 */
import { DEFAULT_PAGE_FONTS, LIMITS, UNITS_PER_EM, type FontTable, type PageFontTables } from '../data';
import { breakLines, fits, measureText, wordAdvance } from '../text';
import type { CompositeBlock, FormEntry } from '../types';
import { footerBaseline, footerParts } from './footer';
import { barPart, menuBrandAdvance } from './navbar';
import { surfaceNeed, surfaceParts, type PartFn } from './surface';

export type { PartGrid, PartNeed } from './surface';

/** `lines(x, i)`: x broken greedily at measure W - i*s - 1. */
function textPartIn(text: string, insetEm: number, font: FontTable): PartFn {
  const measured = measureText(text, font);
  return (size, width) => breakLines(measured, size, width - insetEm * size);
}

/** `chips(X, p)`: labels padded by p em each side, one em apart, broken greedily; each line is p+1 lines tall. */
function chipPartIn(labels: readonly string[], padEm: number, font: FontTable): PartFn {
  return chipWidths(labels.map((label) => wordAdvance(label, font) + 2 * padEm * UNITS_PER_EM), padEm);
}

/** A menu bar's chips: its brand (with any logo) and links, unpadded. */
function menuChipPart(block: Extract<CompositeBlock, { kind: 'menu' }>, font: FontTable): PartFn {
  return chipWidths([menuBrandAdvance(block, font), ...block.links.map((link) => wordAdvance(link, font))], 0);
}

function chipWidths(widths: readonly number[], padEm: number): PartFn {
  return (size, width) => {
    let rows = 0;
    let used = -1;
    let overflow = false;
    for (const unit of widths) {
      if (!fits(unit, size, width)) overflow = true;
      if (used >= 0 && fits(used + UNITS_PER_EM + unit, size, width)) used += UNITS_PER_EM + unit;
      else {
        rows += 1;
        used = unit;
      }
    }
    return { lines: rows * (padEm + 1), overflow };
  };
}

/** `display(x, i)`: one word at twice the text size, two lines tall. */
function displayPartIn(word: string, insetEm: number, font: FontTable): PartFn {
  const doubled = 2 * wordAdvance(word, font);
  return (size, width) => ({ lines: 2, overflow: !fits(doubled, size, width - insetEm * size) });
}

/** `title(x, i)`: x in the display font, broken greedily at twice the text size; each line is two lines tall. */
function titlePartIn(text: string, insetEm: number, font: FontTable): PartFn {
  const measured = measureText(text, font);
  return (size, width) => {
    const broken = breakLines(measured, 2 * size, width - insetEm * size);
    return { lines: 2 * broken.lines, overflow: broken.overflow };
  };
}

function blank(lines: number): PartFn {
  return () => ({ lines, overflow: false });
}

const [PLOT_LO, PLOT_HI] = LIMITS.composite.plotLines;

/** `plot`: floor(W / (3L)) lines, clamped to the plot range. */
const plot: PartFn = (_size, width, lineHeight) => {
  const lines = Math.floor(width / (LIMITS.composite.plotWidthLines * lineHeight));
  return { lines: Math.min(PLOT_HI ?? 0, Math.max(PLOT_LO ?? 0, lines)), overflow: false };
};

/** SPEC 2.5, Forms: the parts of one form entry. */
function entryParts(entry: FormEntry, textPart: (text: string, insetEm: number) => PartFn, chipPart: (labels: readonly string[], padEm: number) => PartFn): PartFn[] {
  if (typeof entry === 'string') return [blank(3)];
  if ('section' in entry) return [blank(1), textPart(entry.section, 0)];
  const parts = [textPart(entry.required === true ? `${entry.label} *` : entry.label, 0)];
  if (entry.help !== undefined) parts.push(textPart(entry.help, 0));
  switch (entry.type) {
    case 'radio': case 'checkboxes': return [...parts, ...(entry.options ?? []).map((option) => textPart(option, 2))];
    case 'yesno': return [...parts, chipPart(['Yes', 'No'], 1)];
    case 'long': return [...parts, blank(4)];
    default: return [...parts, blank(2)];
  }
}

/**
 * The parts of SPEC 2.5's table for a block, every text measured in the page's body font (SPEC 2.7) except a
 * hero's title, which is in the display font.
 */
function partsOf(block: CompositeBlock, fonts: PageFontTables): PartFn[] {
  const font = fonts.body;
  const textPart = (text: string, insetEm: number): PartFn => textPartIn(text, insetEm, font);
  const chipPart = (labels: readonly string[], padEm: number): PartFn => chipPartIn(labels, padEm, font);
  const displayPart = (word: string, insetEm: number): PartFn => displayPartIn(word, insetEm, font);
  const maybe = (text: string | undefined, insetEm: number): PartFn[] => (text === undefined ? [] : [textPart(text, insetEm)]);
  switch (block.kind) {
    case 'list': return block.items.map((item) => textPart(item, 2));
    case 'quote': return [textPart(block.text, 2), ...maybe(block.cite, 2)];
    case 'qa': return [textPart(block.question, 0), textPart(block.answer, 0)];
    case 'divider': return [blank(1)];
    case 'buttons': return [chipPart(block.labels, 1)];
    case 'menu': return [block.arrangement === undefined ? menuChipPart(block, font) : barPart(block, font), blank(1)];
    case 'number': return [textPart(block.label, 0), displayPart(block.value, 0)];
    case 'chart': return [textPart(block.title, 0), plot, blank(1)];
    case 'rating': return [textPart(block.question, 0), blank(2)];
    case 'steps': return [...maybe(block.title, 0), chipPart(block.steps, 1), blank(6)];
    case 'form': return [textPart(block.title, 0), ...block.fields.flatMap((entry) => entryParts(entry, textPart, chipPart)), chipPart([block.submit], 1)];
    case 'banner': return [blank(2)];
    case 'hero': return [titlePartIn(block.title, 0, fonts.display), ...maybe(block.text, 0), blank(1), chipPart(block.labels, 1)];
    default: return [];
  }
}

/** The block's need at a box width, in lines of `lineHeight`, as a function of (size, width, lineHeight). */
export function compositeNeed(block: CompositeBlock, fonts: PageFontTables = DEFAULT_PAGE_FONTS): PartFn {
  const surface = block.kind === 'footer' ? footerParts(block, fonts.body) : surfaceParts(block, fonts.body);
  if (surface) return surfaceNeed(surface);
  const parts = partsOf(block, fonts);
  return (size, width, lineHeight) => {
    let lines = 0;
    let overflow = false;
    for (const part of parts) {
      const need = part(size, width, lineHeight);
      lines += need.lines;
      overflow ||= need.overflow;
    }
    return { lines, overflow };
  };
}

/**
 * How far down a composite box its first line of text starts, in half lines (SPEC 2.5 "First baseline"), or
 * undefined for kinds that draw no text and for a hero, whose title reads as a heading. Read off the parts
 * table: the padding lines above the first text part, twice, plus a chip's padding when the first text sits in chips.
 */
export function compositeBaseline(block: CompositeBlock): number | undefined {
  switch (block.kind) {
    case 'divider':
    case 'banner':
    case 'hero':
      return undefined;
    case 'buttons': return 1;
    case 'steps': return block.title === undefined ? 1 : 0;
    case 'card':
    case 'price':
      return 2 * 1;
    case 'footer': return footerBaseline(block);
    default: return 0;
  }
}

export function isComposite(block: { kind: string }): block is CompositeBlock {
  return block.kind !== 'text' && block.kind !== 'heading' && block.kind !== 'image';
}
