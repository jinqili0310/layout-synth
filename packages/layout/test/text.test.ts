import { breakLines as verifierBreakLines, measureText as verifierMeasure } from '@layout-synth/layout-verify';
import { describe, expect, it } from 'vitest';
import { breakLines, charsPerLine, countLines, measureText, wordAdvance } from '../src/index';
import { UNITS_PER_EM } from '../src/fonts';
import { randomWords, seededRandom } from './random-page';

describe('countLines (SPEC 4.3)', () => {
  it('keeps one pixel of the box free: "i i" (1568 Inter units) fits 14 px at 16 px but not 13 px', () => {
    // In U = 125 Inter units: 196000 * 16 = 3136000 <= (14 - 1) * 256000, but > (13 - 1) * 256000.
    expect(countLines(measureText('i i'), 16, 14)).toEqual({ lines: 1, overflow: false });
    expect(countLines(measureText('i i'), 16, 13)).toEqual({ lines: 2, overflow: false });
  });

  it('reports a word wider than the measure as overflow on a line of its own', () => {
    // "i" is 496 Inter units (62000 U): 62000 * 16 = 992000 > (4 - 1) * 256000 = 768000.
    expect(countLines(measureText('i i'), 16, 4)).toEqual({ lines: 2, overflow: true });
    expect(countLines(measureText('i'), 16, 5)).toEqual({ lines: 1, overflow: false });
  });

  it('agrees with the verifier on random texts, sizes and widths', () => {
    const next = seededRandom(7);
    for (let k = 0; k < 400; k++) {
      const text = randomWords(next, 1 + Math.floor(next() * 200));
      const size = [16, 26, 42, 68, 110][Math.floor(next() * 5)] ?? 16;
      const width = 40 + Math.floor(next() * 1400);
      const ours = countLines(measureText(text), size, width);
      expect(ours).toEqual(verifierBreakLines(verifierMeasure(text), size, width));
    }
  });
});

describe('breakLines', () => {
  it('gives the lines countLines counts, each within the measure and none able to take the next word', () => {
    const next = seededRandom(11);
    const space = wordAdvance(' ');
    for (let k = 0; k < 300; k++) {
      const text = randomWords(next, 1 + Math.floor(next() * 120));
      const size = [16, 26, 42][Math.floor(next() * 3)] ?? 16;
      const width = 200 + Math.floor(next() * 900);
      const measured = measureText(text);
      const starts = breakLines(measured, size, width);
      expect(starts.length).toBe(countLines(measured, size, width).lines);
      const words = text.split(' ');
      starts.forEach((start, i) => {
        const end = starts[i + 1] ?? words.length;
        const units = wordAdvance(words.slice(start, end).join(' '));
        if (end - start > 1) expect(units * size).toBeLessThanOrEqual((width - 1) * UNITS_PER_EM);
        if (end < words.length) expect((units + space + wordAdvance(words[end] ?? '')) * size).toBeGreaterThan((width - 1) * UNITS_PER_EM);
      });
    }
  });
});

describe('charsPerLine', () => {
  it('estimates line capacity from the text\'s own mean glyph width', () => {
    // "i i i i": 7 characters over 4 * 496 + 3 * 576 = 3712 Inter units; a 101 px box at 16 px holds
    // floor(100 * 2048 * 7 / (16 * 3712)) = 24 such characters (the ratio is the same in U).
    expect(charsPerLine(measureText('i i i i'), 16, 101)).toBe(24);
  });
});
