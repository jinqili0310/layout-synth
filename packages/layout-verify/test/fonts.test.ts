import { describe, expect, it } from 'vitest';
import { FONT_TABLES, UNITS_PER_EM, fontTableOf } from '../src/data';
import { verify } from '../src/verify';
import { measureText, widestAdvance, wordAdvance } from '../src/text';
import type { Page } from '../src/types';
import { constructAlone } from './construct';

const INTER = fontTableOf('inter');

/** A word within `maxUnits` in Inter but over it in some other bundled font: one glyph repeated. */
function legalOnlyInInter(maxUnits: number): string | undefined {
  for (const [cp, adv] of INTER.advances.entries()) {
    if (adv <= 0 || cp <= 32) continue;
    const word = String.fromCharCode(cp).repeat(Math.floor(maxUnits / adv));
    if (widestAdvance(word) > maxUnits) return word;
  }
  return undefined;
}

const LONG = Array.from({ length: 60 }, (_, i) => ['quiet', 'mornings', 'brew', 'a', 'slow', 'cup', 'of', 'coffee'][i % 8]).join(' ');

describe('fonts (SPEC 2.7, 4.1)', () => {
  it('reads every bundled font in one common unit per em', () => {
    expect(FONT_TABLES.map((f) => f.id)).toEqual(['inter', 'dm-serif-display', 'lora', 'space-grotesk', 'fraunces', 'dm-sans']);
    expect(UNITS_PER_EM).toBe(256000);
    for (const font of FONT_TABLES) expect(font.space).toBeGreaterThan(0);
    expect(new Set(FONT_TABLES.map((f) => wordAdvance('Hello', f))).size).toBe(FONT_TABLES.length);
  });

  it('checks the word limits in every font, not only the fonts the page names', () => {
    const word = legalOnlyInInter(14 * UNITS_PER_EM) ?? '';
    expect(wordAdvance(word, INTER)).toBeLessThanOrEqual(14 * UNITS_PER_EM);
    expect(widestAdvance(word)).toBeGreaterThan(14 * UNITS_PER_EM);
    const page: Page = { format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks: [{ id: 't', kind: 'text', text: word }] };
    expect(verify(page, {}).counts['input.limit']).toBe(1);
  });

  it('measures text in the body font and headings in the display font', () => {
    const inter = measureText(LONG, INTER);
    const grotesk = measureText(LONG, fontTableOf('space-grotesk'));
    expect(grotesk.space).not.toBe(inter.space);
    const base: Page = {
      format: 'layout-page/1', heuristic: { kind: 'golden' },
      blocks: [{ id: 'h', kind: 'heading', level: 1, text: LONG.slice(0, LONG.lastIndexOf(' ', 200)) }, { id: 't', kind: 'text', text: LONG }],
    };
    const inInter = constructAlone(base);
    expect(verify(base, inInter).violations).toEqual([]);
    for (const fonts of [{ body: 'space-grotesk' }, { display: 'dm-serif-display' }]) {
      const page = { ...base, fonts };
      expect(verify(page, constructAlone(page)).violations).toEqual([]);
      // A layout made for one font clips in a wider one (a narrower one may sit within the line of slack).
      const reds = [verify(page, inInter), verify(base, constructAlone(page))];
      expect(reds.some((r) => r.counts['clip.text'] !== undefined)).toBe(true);
      expect(reds.flatMap((r) => r.violations).every((v) => v.block === (fonts.body ? 't' : 'h'))).toBe(true);
    }
  });

  it('rejects an unknown font and unknown fonts fields', () => {
    const page = (fonts: unknown) => ({ format: 'layout-page/1', heuristic: { kind: 'golden' }, fonts, blocks: [] });
    expect(verify(page({ body: 'comic-sans' }), {}).counts['input.schema']).toBe(1);
    expect(verify(page({ heading: 'inter' }), {}).counts['input.schema']).toBe(1);
    expect(verify(page({}), constructAlone(page({}) as Page)).violations).toEqual([]);
  });
});
