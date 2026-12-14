import { describe, expect, it } from 'vitest';
import { ADVANCES, DENSITIES, PRESETS, UNITS_PER_EM, type Density } from '../src/data';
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
const PART_WORD = widestWord(8 * UNITS_PER_EM);
const LABEL = widestWord(9 * UNITS_PER_EM);
const DISPLAY = widestWord((9 * UNITS_PER_EM) / 2);

/** Composites at their limits: the widest words, labels and display words, and the most parts (SPEC 2.5). */
function worstComposites(): Block[] {
  const words = (count: number) => Array.from({ length: count }, () => PART_WORD).join(' ');
  const labels = (count: number) => Array.from({ length: count }, () => LABEL);
  return [
    { id: 'list', kind: 'list', style: 'numbered', items: Array.from({ length: 12 }, () => words(3)) },
    { id: 'quote', kind: 'quote', text: words(6), cite: PART_WORD },
    { id: 'qa', kind: 'qa', question: words(2), answer: words(9) },
    { id: 'divider', kind: 'divider' },
    { id: 'buttons', kind: 'buttons', labels: labels(3) },
    { id: 'menu', kind: 'menu', brand: LABEL, links: labels(6) },
    { id: 'card', kind: 'card', title: PART_WORD, text: words(3) },
    { id: 'number', kind: 'number', value: DISPLAY, label: PART_WORD },
    { id: 'price', kind: 'price', plan: PART_WORD, amount: DISPLAY, period: PART_WORD, features: Array.from({ length: 8 }, () => PART_WORD) },
    { id: 'chart', kind: 'chart', title: PART_WORD, bars: labels(12).map((label, i) => ({ label, value: i * 9e7 })) },
    { id: 'rating', kind: 'rating', question: PART_WORD },
    { id: 'steps', kind: 'steps', title: PART_WORD, steps: labels(6) },
    { id: 'form', kind: 'form', title: PART_WORD, fields: labels(8), submit: LABEL },
    { id: 'footer', kind: 'footer', text: words(2), links: labels(6) },
    { id: 'banner', kind: 'banner', items: labels(8) },
  ];
}

function worstCasePage(heuristic: Heuristic, density?: Density): Page {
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
    ...worstComposites(),
  ];
  return { format: 'layout-page/1', heuristic, ...(density === undefined ? {} : { density }), blocks };
}

const HEURISTICS: Heuristic[] = [...PRESETS.keys()].map((key) => (key === 'golden' ? { kind: 'golden' } : { kind: 'modular', ratio: key }));
const name = (h: Heuristic): string => (h.kind === 'golden' ? 'golden' : h.ratio);
const CASES: [string, Heuristic, Density][] = HEURISTICS.flatMap((h) => DENSITIES.map((d): [string, Heuristic, Density] => [name(h), h, d]));

describe('feasibility (SPEC 8)', () => {
  it('uses words at the input limits', () => {
    expect(verify(worstCasePage({ kind: 'golden' }), { format: 'layout/2', frames: [], rows: [] }).counts['input.limit']).toBeUndefined();
    expect(verify({ ...worstCasePage({ kind: 'golden' }), blocks: [{ id: 'x', kind: 'text', text: `${TEXT_WORD}M` }] }, {}).counts['input.limit']).toBe(1);
    const over: Block[] = [
      { id: 'w', kind: 'quote', text: `${PART_WORD}M` },
      { id: 'l', kind: 'buttons', labels: [`${LABEL}M`] },
      { id: 'd', kind: 'number', value: `${DISPLAY}M`, label: 'x' },
      { id: 'b', kind: 'chart', title: 'x', bars: [{ label: `${LABEL}M`, value: 1 }] },
    ];
    expect(verify({ ...worstCasePage({ kind: 'golden' }), blocks: over }, {}).counts['input.limit']).toBe(4);
  });

  it.each(CASES)('the all-alone layout passes every rule for %s at %s density', (_key, heuristic, density) => {
    const page = worstCasePage(heuristic, density);
    const report = verify(page, constructAlone(page));
    expect(report.violations).toEqual([]);
  });
});
