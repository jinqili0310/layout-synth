/**
 * The brand mark's colours in a section (docs/editor/site.md "Logo"): the first of the pack's pairs whose letter
 * reads on its box (4.5:1) and whose box stands out from the section (3:1), from the accent and its text, the title
 * colour with the surface, and the text colour with the page; the title pair when none passes both.
 */
import { contrast, hexRgb } from './colour';
import type { Slot } from './packs';

export interface MarkColours {
  mark: string;
  onMark: string;
}

const PAIRS: readonly (readonly [Slot, Slot])[] = [['accent', 'onAccent'], ['title', 'surface'], ['ink', 'bg']];
const LETTER = 4.5;
const BOX = 3;

function ratio(a: string, b: string): number {
  return hexRgb(a) && hexRgb(b) ? contrast(a, b) : 0;
}

export function markColours(c: Readonly<Record<Slot, string>>): MarkColours {
  const found = PAIRS.find(([box, letter]) => ratio(c[box], c[letter]) >= LETTER && ratio(c[box], c.bg) >= BOX);
  const [box, letter] = found ?? ['title', 'surface'];
  return { mark: c[box], onMark: c[letter] };
}
