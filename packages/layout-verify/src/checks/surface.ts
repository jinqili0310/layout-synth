/**
 * The surface kinds of SPEC 2.5 (card, price, footer), read off the parts table with the verifier's own text
 * measurement. A footer's `columns` part needs the tier's grid: its columns sit on grid columns (SPEC 2.5 "Columns").
 */
import type { FontTable } from '../data';
import { breakLines, fits, measureText, wordAdvance } from '../text';
import type { CompositeBlock } from '../types';

export interface PartNeed {
  lines: number;
  overflow: boolean;
}

/** The tier's column count and gutter, which only a footer's columns read. */
export interface PartGrid {
  columns: number;
  gutter: number;
}

export type PartFn = (size: number, width: number, lineHeight: number, grid?: PartGrid) => PartNeed;

function textIn(text: string, insetEm: number, font: FontTable): PartFn {
  const measured = measureText(text, font);
  return (size, width) => breakLines(measured, size, width - insetEm * size);
}

function pad(lines: number): PartFn {
  return () => ({ lines, overflow: false });
}

function sum(parts: readonly PartFn[], size: number, width: number, lineHeight: number): PartNeed {
  let lines = 0;
  let overflow = false;
  for (const part of parts) {
    const need = part(size, width, lineHeight);
    lines += need.lines;
    overflow ||= need.overflow;
  }
  return { lines, overflow };
}

/** The pixel width of grid columns first..last of a box `width` wide, n columns and gutter g (SPEC 3.2). */
function span(width: number, grid: PartGrid, first: number, last: number): number {
  const { columns: n, gutter: g } = grid;
  const shared = width - (n - 1) * g;
  return last * g + Math.floor(((last + 1) * shared) / n) - (first * g + Math.floor((first * shared) / n));
}

/** `columns(C1, C2, C3)`: side by side on 6/3/3 twelfths (n >= 8) when nothing overflows, else stacked with a line between. */
function columns(groups: readonly (readonly PartFn[])[]): PartFn {
  return (size, width, lineHeight, grid) => {
    if (grid && grid.columns >= 8) {
      const n = grid.columns;
      const bounds = [[0, n / 2 - 1], [n / 2, (3 * n) / 4 - 1], [(3 * n) / 4, n - 1]];
      const needs = groups.map((group, i) => sum(group, size, span(width, grid, bounds[i]?.[0] ?? 0, bounds[i]?.[1] ?? 0), lineHeight));
      if (needs.every((need) => !need.overflow)) return { lines: Math.max(0, ...needs.map((need) => need.lines)), overflow: false };
    }
    const filled = groups.filter((group) => group.length > 0).map((group) => sum(group, size, width, lineHeight));
    return {
      lines: filled.reduce((total, need) => total + need.lines, Math.max(0, filled.length - 1)),
      overflow: filled.some((need) => need.overflow),
    };
  };
}

/** A footer link column: the optional title, then a line per link; no parts without links. */
function linkColumn(title: string | undefined, links: readonly string[], font: FontTable): PartFn[] {
  if (links.length === 0) return [];
  return [...(title === undefined ? [] : [textIn(title, 0, font)]), ...links.map((link) => textIn(link, 0, font))];
}

/** `display(x, i)`: the word at twice the size on two lines. */
function displayIn(word: string, insetEm: number, font: FontTable): PartFn {
  const doubled = 2 * wordAdvance(word, font);
  return (size, width) => ({ lines: 2, overflow: !fits(doubled, size, width - insetEm * size) });
}

/** The parts of a card, price or footer, or undefined for every other kind. */
export function surfaceParts(block: CompositeBlock, font: FontTable): PartFn[] | undefined {
  switch (block.kind) {
    case 'card': return [pad(1), textIn(block.title, block.icon === undefined ? 3 : 5, font), textIn(block.text, 3, font), pad(1)];
    case 'price': {
      const features = block.features.map((feature) => textIn(feature, 4, font));
      return [pad(1), textIn(block.plan, 3, font), displayIn(block.amount, 3, font),
        ...(block.period === undefined ? [] : [textIn(block.period, 3, font)]),
        ...(features.length > 0 ? [pad(1), ...features] : []), pad(1)];
    }
    case 'footer': {
      const brand = [...(block.brand === undefined ? [] : [textIn(block.brand, 0, font)]), textIn(block.text, 0, font)];
      const body = columns([brand, linkColumn(block.linksTitle, block.links, font), linkColumn(block.helpTitle, block.help ?? [], font)]);
      const note = block.note === undefined ? [] : [pad(1), textIn(block.note, 0, font)];
      return [pad(2), body, ...note, pad(2)];
    }
    default: return undefined;
  }
}

/** Sum of a surface's parts at one width, the grid passed to its columns. */
export function surfaceNeed(parts: readonly PartFn[]): PartFn {
  return (size, width, lineHeight, grid) => {
    let lines = 0;
    let overflow = false;
    for (const part of parts) {
      const need = part(size, width, lineHeight, grid);
      lines += need.lines;
      overflow ||= need.overflow;
    }
    return { lines, overflow };
  };
}
