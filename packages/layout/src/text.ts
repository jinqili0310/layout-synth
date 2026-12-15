/** Text measurement and greedy line breaking (SPEC 4), from the font data alone. */
import { DEFAULT_FONT, FONTS, UNITS_PER_EM, type FontData } from './fonts';

/** Advance of a word in font units in `font`, or -1 when a character has no entry in the font data. */
export function wordAdvance(word: string, font: FontData = DEFAULT_FONT): number {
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
  words: Int32Array;
  widest: number;
  /** Characters including spaces, and their total advance: the text's own average glyph width. */
  chars: number;
  units: number;
  /** The advance of a space in the font the text was measured in. */
  space: number;
}

export function measureText(text: string, font: FontData = DEFAULT_FONT): MeasuredText {
  const parts = text.split(' ');
  const words = Int32Array.from(parts, (part) => wordAdvance(part, font));
  let widest = 0;
  let units = font.space * (parts.length - 1);
  for (const adv of words) {
    widest = Math.max(widest, adv);
    units += adv;
  }
  return { words, widest, chars: text.length, units, space: font.space };
}

/** The greatest advance of a word over every bundled font (SPEC 2.4 limits), -1 when one has no glyph. */
export function widestWordAdvance(word: string): number {
  let widest = 0;
  for (const font of FONTS) {
    const adv = wordAdvance(word, font);
    if (adv < 0) return -1;
    widest = Math.max(widest, adv);
  }
  return widest;
}

/** The greatest advance of a whole text, spaces included, over every bundled font (SPEC 2.4 label limits). */
export function widestTextUnits(text: string): number {
  return Math.max(...FONTS.map((font) => measureText(text, font).units));
}

export interface LineCount {
  lines: number;
  /** A word wider than the measure: SPEC clip.word, so the box is unusable at this width. */
  overflow: boolean;
}

/** Greedy first fit at size `size` in a box `width` px wide; the measure is width - 1 (SPEC 4.3). */
export function countLines(text: MeasuredText, size: number, width: number): LineCount {
  const limit = (width - 1) * UNITS_PER_EM;
  const { words } = text;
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
  return { lines, overflow: text.widest * size > limit };
}

/**
 * The lines `countLines` counts: the index of the first word of each line. A renderer can draw these lines as they
 * are (SPEC 4.4) instead of letting the browser break the text.
 */
export function breakLines(text: MeasuredText, size: number, width: number): number[] {
  const limit = (width - 1) * UNITS_PER_EM;
  const { words } = text;
  const starts = [0];
  let current = words[0] ?? 0;
  for (let i = 1; i < words.length; i++) {
    const word = words[i] ?? 0;
    const extended = current + text.space + word;
    if (extended * size <= limit) {
      current = extended;
    } else {
      starts.push(i);
      current = word;
    }
  }
  return starts;
}

/** Average characters per line a box holds, from the text's own mean glyph width (for the measure cost). */
export function charsPerLine(text: MeasuredText, size: number, width: number): number {
  if (text.units === 0) return 0;
  return Math.floor(((width - 1) * UNITS_PER_EM * text.chars) / (size * text.units));
}
