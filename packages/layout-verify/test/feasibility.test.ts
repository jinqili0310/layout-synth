import { describe, expect, it } from 'vitest';
import { ADVANCES, PRESETS, UNITS_PER_EM } from '../src/data';
import { verify } from '../src/verify';
import type { Block, Heuristic, Page } from '../src/types';
import { constructAlone } from './construct';

/** The widest word the limits allow: widest glyphs first, then the widest glyph that still fits. */
function widestWord(maxUnits: number): string {
  const glyphs = [...ADVANCES.entries()].filter(([cp, adv]) => adv > 0 && cp > 32).sort((a, b) => b[1] - a[1]);
  let word = '';
  let used = 0;
  for (const [cp, adv] of glyphs) {
    while (used + adv <= maxUnits) {
      word += String.fromCharCode(cp);
      used += adv;
    }
  }
  return word;
}

const TEXT_WORD = widestWord(14 * UNITS_PER_EM);
const HEADING_WORD = widestWord((15 * UNITS_PER_EM) / 2);

function worstCasePage(heuristic: Heuristic): Page {
  const image = (id: string, aspect: number[], cropTolerance: number): Block => ({ id, kind: 'image', src: `${id}.jpg`, aspect, cropTolerance, minWidth: 224, maxWidth: 720 });
  const blocks: Block[] = [
    { id: 'h1', kind: 'heading', level: 1, text: `${HEADING_WORD} ${HEADING_WORD}` },
    { id: 'h2', kind: 'heading', level: 2, text: HEADING_WORD },
    { id: 'h3', kind: 'heading', level: 3, text: HEADING_WORD },
    { id: 'long', kind: 'text', text: Array.from({ length: 40 }, () => TEXT_WORD).join(' '), minWidth: 224, maxWidth: 720 },
    { id: 'short', kind: 'text', text: 'i', minWidth: 224, maxWidth: 720 },
    image('widest', [4, 1], 10),
    image('square', [1, 1], 10),
    image('portrait', [2, 3], 50),
    image('nearly-square', [10, 11], 10),
    image('odd-terms', [9973, 2500], 10),
  ];
  return { format: 'layout-page/1', heuristic, blocks };
}

const HEURISTICS: Heuristic[] = [...PRESETS.keys()].map((key) => (key === 'golden' ? { kind: 'golden' } : { kind: 'modular', ratio: key }));

describe('feasibility (SPEC 8)', () => {
  it('uses words at the input limits', () => {
    expect(verify(worstCasePage({ kind: 'golden' }), { format: 'layout/2', frames: [], rows: [] }).counts['input.limit']).toBeUndefined();
    expect(verify({ ...worstCasePage({ kind: 'golden' }), blocks: [{ id: 'x', kind: 'text', text: `${TEXT_WORD}M` }] }, {}).counts['input.limit']).toBe(1);
  });

  it.each(HEURISTICS)('the all-alone layout passes every rule for %o', (heuristic) => {
    const page = worstCasePage(heuristic);
    const report = verify(page, constructAlone(page));
    expect(report.violations).toEqual([]);
  });
});
