/** Composite blocks (SPEC 2.5): input rules, need, and whole layouts that agree with at(w) and pass the verifier. */
import { verify } from '@layout-synth/layout-verify';
import { describe, expect, it } from 'vitest';
import { breakChips, compositeNeed, compositeParts, createSolver, evaluateLayout, frameRecord, isComposite, solve, validatePage, type Block, type LayoutPage } from '../src/index';
import { UNITS_PER_EM } from '../src/fonts';
import { everyComposite, randomComposite } from './composite-blocks';
import { HEURISTICS, randomWords, seededRandom } from './random-page';

const page = (blocks: Block[] | unknown[], heuristic = HEURISTICS[0]): LayoutPage =>
  ({ format: 'layout-page/1', heuristic, blocks } as LayoutPage);
const rulesOf = (block: unknown) => validatePage(page([block])).map((issue) => issue.rule);

function mixedPage(seed: number, count: number, heuristic = HEURISTICS[0]): LayoutPage {
  const next = seededRandom(seed);
  return page(Array.from({ length: count }, (_, i): Block => {
    const roll = next();
    if (roll < 0.5) return randomComposite(next, `b${i}`);
    if (roll < 0.6) return { id: `b${i}`, kind: 'heading', level: 2, text: randomWords(next, 4) };
    if (roll < 0.8) return { id: `b${i}`, kind: 'image', src: `b${i}.jpg`, aspect: [4, 3] };
    return { id: `b${i}`, kind: 'text', text: randomWords(next, 1 + Math.floor(next() * 60)) };
  }), heuristic);
}

describe('composite input rules (SPEC 2.4, 2.5)', () => {
  it('accepts one block of every kind, and random composites', () => {
    expect(validatePage(page(everyComposite()))).toEqual([]);
    const next = seededRandom(5);
    const random = Array.from({ length: 300 }, (_, i) => randomComposite(next, `r${i}`));
    expect(validatePage(page(random))).toEqual([]);
  });

  it('rejects bad counts, lengths, labels, display words, bars and unknown fields', () => {
    expect(rulesOf({ id: 'a', kind: 'list', style: 'bulleted', items: [] })).toEqual(['composite.count']);
    expect(rulesOf({ id: 'a', kind: 'list', style: 'dotted', items: ['x'] })).toEqual(['composite.style']);
    expect(rulesOf({ id: 'a', kind: 'buttons', labels: ['a', 'b', 'c', 'd'] })).toEqual(['composite.count']);
    expect(rulesOf({ id: 'a', kind: 'buttons', labels: ['WWWWWWWWWWWWW'] })).toEqual(['composite.label-width']);
    expect(rulesOf({ id: 'a', kind: 'buttons', labels: ['two  spaces'] })).toEqual(['composite.label']);
    expect(rulesOf({ id: 'a', kind: 'number', value: 'two words', label: 'x' })).toEqual(['composite.display']);
    expect(rulesOf({ id: 'a', kind: 'number', value: 'WWWWWWW', label: 'x' })).toEqual(['composite.display-width']);
    expect(rulesOf({ id: 'a', kind: 'qa', question: 'Q', answer: 'x'.repeat(10) + ' y'.repeat(1000) })).toEqual(['text.length']);
    expect(rulesOf({ id: 'a', kind: 'quote', text: 'WWWWWWWWWW' })).toEqual(['text.word-width']);
    expect(rulesOf({ id: 'a', kind: 'chart', title: 't', bars: [{ label: 'x', value: 1.5 }] })).toEqual(['composite.bar']);
    expect(rulesOf({ id: 'a', kind: 'divider', text: 'x' })).toEqual(['block.shape']);
  });
});

describe('composite need (SPEC 2.5)', () => {
  const [list, , , divider, buttons] = everyComposite();
  it('sums its parts in whole lines', () => {
    if (!list || !divider || !isComposite(list) || !isComposite(divider)) throw new Error('fixture');
    expect(compositeNeed(compositeParts(divider), 16, 24, 300)).toBe(24);
    expect(compositeNeed(compositeParts(list), 16, 24, 2000)).toBe(48);
    expect(compositeNeed(compositeParts(list), 16, 24, 240)).toBeGreaterThan(48);
    expect(compositeNeed(compositeParts(list), 16, 24, 240) % 24).toBe(0);
  });

  it('wraps chips onto new lines with a one-em gap, and reports a chip wider than the measure', () => {
    if (!buttons || !isComposite(buttons)) throw new Error('fixture');
    const em = UNITS_PER_EM;
    const units = Int32Array.from([3 * em, 3 * em, 3 * em]);
    expect(breakChips(units, 16, 1 + 7 * 16)).toEqual({ starts: [0, 2], overflow: false });
    expect(breakChips(units, 16, 40).overflow).toBe(true);
    expect(compositeNeed(compositeParts(buttons), 16, 24, 2000)).toBe(48);
  });
});

describe('composite layouts', () => {
  it('agree with at(w) at every width, and pass the verifier, in every heuristic', () => {
    HEURISTICS.forEach((heuristic, h) => {
      const input = mixedPage(900 + h, 40, heuristic);
      const solver = createSolver(input);
      const layout = solver.layout();
      for (let w = 320; w <= 2560; w += h === 0 ? 1 : 7) {
        const { frame, rows } = solver.at(w);
        const expected = JSON.stringify({ frame: frameRecord(frame), rows: rows.map(({ lane, split, height, boxes }) => ({ lane, split, height, boxes })) });
        expect(JSON.stringify(evaluateLayout(layout, w)), `width ${w}`).toBe(expected);
      }
      const report = verify(input, solve(input), { maxViolations: 20 });
      expect(report.violations.map((v) => `${v.code} ${v.block} ${v.from}-${v.to} ${v.details}`)).toEqual([]);
    });
  }, 60_000);

  it('give a menu bar and a footer a full-lane row of their own, whatever their hints (SPEC 3.3)', () => {
    const input = page([
      { id: 't', kind: 'text', text: 'Short.' },
      { id: 'm', kind: 'menu', brand: 'Acme', links: ['Shop'], beside: true, span: 3 },
      { id: 'i', kind: 'image', src: 'i.jpg', aspect: [4, 3], beside: true },
      { id: 'f', kind: 'footer', text: 'Made here.', links: [], beside: true, span: 4 },
    ]);
    const solver = createSolver(input);
    for (let w = 320; w <= 2560; w += 37) {
      const bars = solver.at(w).rows.filter((row) => row.boxes.some((box) => box.block === 'm' || box.block === 'f'));
      expect(bars.map((row) => [row.lane, row.boxes.length]), `width ${w}`).toEqual([['full', 1], ['full', 1]]);
    }
    expect(verify(input, solve(input)).violations).toEqual([]);
  });

  it('lay out every kind together and give composite boxes the text font size', () => {
    const input = page(everyComposite());
    const at = createSolver(input).at(1280);
    const boxes = at.rows.flatMap((row) => row.boxes);
    expect(boxes.map((box) => box.block).sort()).toEqual(everyComposite().map((b) => b.id).sort());
    expect(new Set(boxes.map((box) => box.fontSize))).toEqual(new Set([16]));
    expect(verify(input, solve(input)).violations).toEqual([]);
  });
});
