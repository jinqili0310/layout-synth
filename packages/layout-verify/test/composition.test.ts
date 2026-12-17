import { describe, expect, it } from 'vitest';
import { createGrid, fillGrid } from '../src/checks/geometry';
import { expectedFontSize } from '../src/checks/structure';
import { UNITS_PER_EM, presetFor, tiersAt, type Tier } from '../src/data';
import { widestAdvance } from '../src/text';
import { verify } from '../src/verify';
import type { Block, Box, ImageBlock, Layout, Page, Row, TextBlock } from '../src/types';
import { constructAlone } from './construct';

const PRESET = presetFor('golden');
const BIG = tiersAt(PRESET)[2] ?? ((): never => { throw new Error('no 12-column tier'); })();

/** The widths of a box on columns 0-5 and one on columns 6-11 at w, and the tier's margin. */
interface Pair {
  left: number;
  right: number;
  margin: number;
}

function pairAt(w: number, tier: Tier): Pair {
  const grid = createGrid();
  fillGrid(grid, w, tier, PRESET.maxContentWidth);
  const width = (first: number, last: number) => (grid.right[last] ?? 0) - (grid.left[first] ?? 0);
  return { left: width(0, 5), right: width(6, 11), margin: tier.margin };
}

/** Heights snapped to the baseline: `round` picks the multiple below or above. */
const snap = (h: number, round: (x: number) => number) => PRESET.baseline * round(h / PRESET.baseline);
/** The least and greatest snapped heights a 2:1 image of crop tolerance 10 takes at a drawn width (SPEC 6.5). */
const least = (drawn: number) => snap((100 * drawn) / (2 * 110), Math.ceil);
const most = (drawn: number) => snap((100 * drawn) / (2 * 90), Math.floor);

interface PairRow {
  boxes: [Partial<Box>, Partial<Box>];
  height: (pair: Pair) => number;
  align?: 'centre';
}

/**
 * L* of a two-block page, with the blocks' rows in the 12-column tier replaced by one full-lane row of both:
 * the first on columns 0-5, the second on columns 6-11.
 */
function withPair(page: Page, spec: PairRow): Layout {
  const layout = constructAlone(page);
  const ids = page.blocks.map((b) => b.id);
  const steps: [number, number][] = [];
  for (let w = BIG.minWidth; w <= BIG.maxWidth; w++) {
    const h = spec.height(pairAt(w, BIG));
    if (steps.at(-1)?.[1] !== h) steps.push([w, h]);
  }
  const boxes = spec.boxes.map((extra, i): Box => {
    const block = page.blocks[i];
    const fontSize = block ? expectedFontSize(block, BIG) : undefined;
    return { block: ids[i] ?? '', col: 6 * i, span: 6, ...(fontSize === undefined ? {} : { fontSize }), ...extra };
  });
  const row: Row = { from: BIG.minWidth, to: BIG.maxWidth, lane: 'full', height: steps, boxes, ...(spec.align ? { align: spec.align } : {}) };
  const kept = layout.rows.filter((r) => r.from < BIG.minWidth);
  const firsts = kept.filter((r) => r.boxes[0]?.block === ids[0]);
  return { ...layout, rows: [...firsts, row, ...kept.slice(firsts.length)] };
}

function page(blocks: Block[], composition?: Page['composition']): Page {
  return { format: 'layout-page/1', heuristic: { kind: 'golden' }, ...(composition ? { composition } : {}), blocks };
}

function codes(input: Page, layout: Layout): string[] {
  return [...new Set(verify(input, layout, { maxViolations: 1000 }).violations.map((v) => v.code))].sort();
}

const IMAGE: ImageBlock = { id: 'p', kind: 'image', src: 'p.jpg', aspect: [2, 1], cropTolerance: 10 };
const PLAIN: TextBlock = { id: 't', kind: 'text', text: 'Neat' };
const TEXT: TextBlock = { ...PLAIN, beside: true };
const fitted = (pair: Pair) => least(pair.left);

describe('centred rows (SPEC 2.8, 6.4, 6.5)', () => {
  it('passes an image beside a short text, centred, where drawn from the top it would be dead.slack', () => {
    const input = page([IMAGE, TEXT]);
    expect(codes(input, withPair(input, { boxes: [{}, {}], height: fitted, align: 'centre' }))).toEqual([]);
    expect(codes(input, withPair(input, { boxes: [{}, {}], height: fitted }))).toEqual(['dead.slack']);
  });

  it('lets a calm row centre only with a box beside the first, a lively one also with an image, a daring one always', () => {
    const plain = PLAIN;
    const layout = (input: Page) => withPair(input, { boxes: [{}, {}], height: fitted, align: 'centre' });
    expect(codes(page([IMAGE, plain]), layout(page([IMAGE, plain])))).toEqual(['align.centre']);
    expect(codes(page([IMAGE, plain], 'lively'), layout(page([IMAGE, plain], 'lively')))).toEqual([]);
    const texts = [{ ...plain, id: 'a' }, { ...plain, id: 'b' }];
    const two = (composition: Page['composition']) => withPair(page(texts, composition), { boxes: [{}, {}], height: () => 48, align: 'centre' });
    expect(codes(page(texts, 'lively'), two('lively'))).toEqual(['align.centre', 'align.needless']);
    expect(codes(page(texts, 'daring'), two('daring'))).toEqual(['align.needless']);
  });

  it('skips align.firstBaseline in a centred row', () => {
    const input = page([PLAIN, { id: 'b', kind: 'buttons', labels: ['Go'], beside: true }]);
    const spec = { boxes: [{}, {}] as PairRow['boxes'], height: () => 48 };
    expect(codes(input, withPair(input, spec))).toEqual(['align.firstBaseline']);
    expect(codes(input, withPair(input, { ...spec, align: 'centre' }))).toEqual([]);
  });

  it('reports a centred row of text boxes as needless when nothing is slack, and dead.centre when every box is', () => {
    const input = page([{ ...TEXT, id: 'a' }, { ...TEXT, id: 'b' }]);
    const at = (h: number) => withPair(input, { boxes: [{}, {}], height: () => h, align: 'centre' });
    expect(codes(input, at(48))).toEqual(['align.needless']);
    expect(codes(input, at(56))).toEqual(['dead.centre']);
  });
});

describe('bleed and slant (SPEC 5, 6.4, 6.5)', () => {
  const bleeding = page([{ ...IMAGE, bleed: true }, TEXT]);
  const drawn = (pair: Pair) => pair.left + pair.margin;
  const bled = (extra: Partial<Box>, height: (pair: Pair) => number = (pair) => least(drawn(pair))) =>
    withPair(bleeding, { boxes: [extra, {}], height, align: 'centre' });

  it('requires the bleed toward the outer column an image touches, and no bleed on other boxes', () => {
    expect(codes(bleeding, bled({ bleed: 'left' }))).toEqual([]);
    expect(codes(bleeding, bled({}))).toEqual(['image.bleed']);
    expect(codes(bleeding, bled({ bleed: 'right' }))).toEqual(['image.bleed']);
    const onText = withPair(bleeding, { boxes: [{ bleed: 'left' }, { bleed: 'right' }], height: (pair) => least(drawn(pair)), align: 'centre' });
    expect(codes(bleeding, onText)).toEqual(['image.bleed']);
  });

  it('crops a bleeding image against its drawn width W + m, not W', () => {
    expect(codes(bleeding, bled({ bleed: 'left' }, (pair) => most(drawn(pair))))).toEqual([]);
    const flat = page([IMAGE, TEXT]);
    expect(codes(flat, withPair(flat, { boxes: [{}, {}], height: (pair) => most(drawn(pair)), align: 'centre' }))).toEqual(['clip.crop']);
    expect(codes(bleeding, bled({ bleed: 'left' }, (pair) => least(pair.left)))).toEqual(['clip.crop']);
  });

  it('slants an image toward its neighbour, and nothing else', () => {
    const input = page([{ ...IMAGE, slant: true }, TEXT]);
    const slanted = (left: Partial<Box>, right: Partial<Box> = {}) => withPair(input, { boxes: [left, right], height: fitted, align: 'centre' });
    expect(codes(input, slanted({ slant: 'right' }))).toEqual([]);
    expect(codes(input, slanted({ slant: 'left' }))).toEqual(['image.slant']);
    expect(codes(input, slanted({}))).toEqual(['image.slant']);
    expect(codes(input, slanted({ slant: 'right' }, { slant: 'left' }))).toEqual(['image.slant']);
  });

  it('defaults bleed and slant on in a daring composition, and lets a block turn them off', () => {
    const daring = page([IMAGE, TEXT], 'daring');
    const layout = withPair(daring, { boxes: [{ bleed: 'left', slant: 'right' }, {}], height: (pair) => least(drawn(pair)), align: 'centre' });
    expect(codes(daring, layout)).toEqual([]);
    const off = page([{ ...IMAGE, bleed: false, slant: false }, TEXT], 'daring');
    expect(codes(off, withPair(off, { boxes: [{}, {}], height: fitted, align: 'centre' }))).toEqual([]);
  });
});

describe('hero (SPEC 2.4, 2.5)', () => {
  const TITLE = 'Make every page neat and tidy, from the first row to the last one, at every width';
  const hero = (fonts?: Page['fonts']): Page => ({
    ...page([{ id: 'h', kind: 'hero', title: TITLE, labels: ['Start'] }]), ...(fonts ? { fonts } : {}),
  });

  it('measures the title in the display font', () => {
    const serif = hero({ display: 'dm-serif-display' });
    expect(codes(serif, constructAlone(serif))).toEqual([]);
    expect(codes(serif, constructAlone(hero())).filter((c) => c === 'clip.text' || c === 'dead.slack')).not.toEqual([]);
    const body = hero({ body: 'dm-serif-display' });
    expect(codes(body, constructAlone(hero()))).toEqual([]);
  });

  it('limits title words to 6.5 em in every font, tighter than other words', () => {
    let word = 'W';
    while (widestAdvance(word) * 2 <= 13 * UNITS_PER_EM) word += 'W';
    expect(widestAdvance(word)).toBeLessThanOrEqual(8 * UNITS_PER_EM);
    const limit = (block: Block) => verify(page([block]), {}).counts['input.limit'];
    expect(limit({ id: 'h', kind: 'hero', title: word, labels: [] })).toBe(1);
    expect(limit({ id: 'h', kind: 'hero', title: 'Go', text: word, labels: [] })).toBeUndefined();
  });
});
