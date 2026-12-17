/**
 * The verifier's own text measurement (SPEC 4): word advances from the font data and the greedy
 * first-fit line breaker with a one-pixel safety measure.
 */
import { DEFAULT_FONT_TABLE, FONT_TABLES, UNITS_PER_EM, type FontTable } from './data';

/** Advance of a word in `font`, in units of U, or -1 when it holds a character the font data lacks. */
export function wordAdvance(word: string, font: FontTable = DEFAULT_FONT_TABLE): number {
  let sum = 0;
  for (let i = 0; i < word.length; i++) {
    const cp = word.charCodeAt(i);
    const adv = cp < 256 ? (font.advances[cp] ?? -1) : -1;
    if (adv < 0) return -1;
    sum += adv;
  }
  return sum;
}

export interface MeasuredText {
  /** Advance of each word, in font units. */
  words: Int32Array;
  /** The largest word advance. */
  widest: number;
  /** The space advance of the font measured in. */
  space: number;
}

export function measureText(text: string, font: FontTable = DEFAULT_FONT_TABLE): MeasuredText {
  const parts = text.split(' ');
  const words = new Int32Array(parts.length);
  let widest = 0;
  parts.forEach((part, i) => {
    const adv = wordAdvance(part, font);
    words[i] = adv;
    if (adv > widest) widest = adv;
  });
  return { words, widest, space: font.space };
}

/** The largest advance of `text` (spaces included) over every bundled font, -1 when one lacks a character (SPEC 2.4). */
export function widestAdvance(text: string): number {
  let widest = 0;
  for (const font of FONT_TABLES) {
    const adv = wordAdvance(text, font);
    if (adv < 0) return -1;
    if (adv > widest) widest = adv;
  }
  return widest;
}

/** True when a run of `units` font units at `size` px fits a box `width` px wide (measure = width - 1). */
export function fits(units: number, size: number, width: number): boolean {
  return units * size <= (width - 1) * UNITS_PER_EM;
}

export interface LineBreak {
  lines: number;
  overflow: boolean;
}

/** Greedy first fit (SPEC 4.3). An overflowing word still takes a line of its own. */
export function breakLines(text: MeasuredText, size: number, width: number): LineBreak {
  const { words } = text;
  if (words.length === 0) return { lines: 0, overflow: false };
  const limit = (width - 1) * UNITS_PER_EM;
  let lines = 1;
  let current = words[0] ?? 0;
  for (let i = 1; i < words.length; i++) {
    const word = words[i] ?? 0;
    const extended = current + text.space + word;
    if (extended * size <= limit) {
      current = extended;
    } else {
      lines++;
      current = word;
    }
  }
  return { lines, overflow: !fits(text.widest, size, width) };
}
