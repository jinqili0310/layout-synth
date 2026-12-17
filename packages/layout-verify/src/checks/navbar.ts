/**
 * A menu bar's `bar(F)` part (SPEC 2.5 "Menu bar arrangements"), read off the spec with the verifier's own text
 * measurement: the arrangement when it has a link and fits the box, else the compact form, which may overflow.
 */
import { UNITS_PER_EM, type FontTable } from '../data';
import { fits, wordAdvance } from '../text';
import type { CompositeBlock } from '../types';
import type { PartFn } from './surface';

type Menu = Extract<CompositeBlock, { kind: 'menu' }>;

const U = UNITS_PER_EM;
const MENU_BUTTON = (3 * U) / 2;

/** The brand's advance: its word, plus a logo's `m/2` em and half an em of gap when it has a logo `m`. */
export function menuBrandAdvance(block: Menu, font: FontTable): number {
  return wordAdvance(block.brand, font) + (block.logo === undefined ? 0 : ((block.logo + 1) * U) / 2);
}

/** Advances with an em between neighbours. */
function runOf(widths: readonly number[]): number {
  return widths.reduce((sum, w, i) => sum + w + (i === 0 ? 0 : U), 0);
}

/** Whether the bar draws its arrangement (true) or collapses to compact (false), at this size and width. */
export function menuKeepsArrangement(block: Menu, font: FontTable, size: number, width: number): boolean {
  const widths = block.links.map((link) => wordAdvance(link, font));
  if (widths.length === 0) return false;
  const b = menuBrandAdvance(block, font);
  const all = runOf(widths);
  const ok = (units: number): boolean => fits(units, size, width);
  switch (block.arrangement) {
    case 'split': return ok(b + 2 * U + all);
    case 'middle': return ok(2 * b + 4 * U + all);
    case 'centred': return ok(b) && ok(all);
    case 'button': return ok(2 * Math.max(runOf(widths.slice(1)), (widths[0] ?? 0) + 2 * U) + b + 4 * U);
    default: return false;
  }
}

/** `bar(F)`: two lines when it draws `centred`, else one; overflowing when the compact form does not fit. */
export function barPart(block: Menu, font: FontTable): PartFn {
  return (size, width) => {
    if (menuKeepsArrangement(block, font, size, width)) return { lines: block.arrangement === 'centred' ? 2 : 1, overflow: false };
    const b = menuBrandAdvance(block, font);
    return { lines: 1, overflow: !fits(block.links.length === 0 ? b : b + U + MENU_BUTTON, size, width) };
  };
}
