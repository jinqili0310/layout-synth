import { describe, expect, it } from 'vitest';
import { breakLines, measureText, wordAdvance } from '../src/text';

// Worked by hand from Inter's own units (unitsPerEm 2048), which font-metrics.json scales by 125 to its common
// U = 256000 (SPEC 4.1): "Hello" = 4936, "world" = 5425, space = 576, so "Hello world" = 10937 units.
// At 16 px it fits one line when 10937 * 16 <= (W - 1) * 2048, i.e. W >= 87.
// "world" alone fits when 5425 * 16 <= (W - 1) * 2048, i.e. W >= 44.
describe('line breaker (SPEC 4.3)', () => {
  const hello = measureText('Hello world');

  it('sums advances from the font data', () => {
    expect(wordAdvance('Hello')).toBe(4936 * 125);
    expect(wordAdvance('world')).toBe(5425 * 125);
  });

  it('breaks exactly at the one-pixel safety measure', () => {
    expect(breakLines(hello, 16, 87)).toEqual({ lines: 1, overflow: false });
    expect(breakLines(hello, 16, 86)).toEqual({ lines: 2, overflow: false });
  });

  it('flags a word wider than the measure and still gives it its own line', () => {
    expect(breakLines(hello, 16, 44)).toEqual({ lines: 2, overflow: false });
    expect(breakLines(hello, 16, 43)).toEqual({ lines: 2, overflow: true });
  });

  it('scales with the font size', () => {
    expect(breakLines(hello, 32, 87)).toEqual({ lines: 2, overflow: false });
    expect(breakLines(hello, 32, 172)).toEqual({ lines: 1, overflow: false });
  });

  it('marks characters the font data lacks', () => {
    expect(wordAdvance('caf\u00e9')).toBeGreaterThan(0);
    expect(wordAdvance('\u0101')).toBe(-1);
  });
});
