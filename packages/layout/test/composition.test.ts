/** Composition (SPEC 2.8): centred rows, bleeding and slanted pictures, the hero, and per-block variants. */
import { describe, expect, it } from 'vitest';
import { createSolver, serializeLayout, solve, solveAt, validatePage, type Block, type Composition, type LayoutPage } from '../src/index';
import { randomBlock, seededRandom } from '../scripts/fuzz/pages';

const SHORT = 'Roasted every Tuesday in small batches, and posted the same day.';
const IMAGE: Block = { id: 'i', kind: 'image', src: 'i.jpg', aspect: [4, 3] };
const TEXT: Block = { id: 't', kind: 'text', text: SHORT };
const WIDE: Block = { id: 'w', kind: 'image', src: 'w.jpg', aspect: [21, 9] };
const HERO: Block = { id: 'h', kind: 'hero', title: 'Coffee worth waking up for', text: SHORT, labels: ['Shop beans', 'Our story'] };

function page(blocks: Block[], composition?: Composition): LayoutPage {
  return { format: 'layout-page/1', heuristic: { kind: 'golden' }, ...(composition ? { composition } : {}), blocks };
}

/** The rows at w as "block,block|align" strings. */
function rows(input: LayoutPage, w: number): string[] {
  return solveAt(input, w).rows.map((row) => `${row.boxes.map((box) => box.block).join(',')}${row.align ? '|centre' : ''}`);
}

const boxOf = (input: LayoutPage, w: number, id: string) => solveAt(input, w).rows.flatMap((row) => row.boxes).find((box) => box.block === id);

describe('centred rows', () => {
  it('puts a picture and a short text the author placed beside it in one centred row from 8 columns', () => {
    const beside = page([IMAGE, { ...TEXT, beside: true }]);
    for (const w of [820, 1440]) expect(rows(beside, w)).toEqual(['i,t|centre']);
    expect(rows(beside, 390)).toEqual(['i', 't']);
  });

  it('centres only centrable rows: calm needs beside, lively also takes any picture, daring takes every row', () => {
    const plain = [IMAGE, TEXT];
    expect(rows(page(plain), 1440).some((row) => row.endsWith('|centre'))).toBe(false);
    expect(rows(page(plain, 'lively'), 1440)).toEqual(['i,t|centre']);
    const texts: Block[] = [{ id: 'q', kind: 'quote', text: SHORT }, { id: 'c', kind: 'card', title: 'Fresh', text: `${SHORT} ${SHORT} ${SHORT}`, beside: true }];
    expect(rows(page(texts, 'lively'), 1440).some((row) => row.endsWith('|centre'))).toBe(rows(page(texts), 1440).some((row) => row.endsWith('|centre')));
  });

  it('serialises align after split and before height', () => {
    const text = serializeLayout(solve(page([IMAGE, { ...TEXT, beside: true }])));
    expect(text).toMatch(/"lane":"wide","split":-?\d+,"align":"centre","height"/);
  });
});

describe('bleed and slant', () => {
  it('bleeds a picture resized to full width on both sides from 8 columns, and never on phones', () => {
    const full = page([{ ...WIDE, bleed: true, span: 12 }]);
    expect(boxOf(full, 1440, 'w')?.bleed).toBe('both');
    expect(boxOf(full, 820, 'w')?.bleed).toBe('both');
    expect(boxOf(full, 390, 'w')?.bleed).toBeUndefined();
    expect(boxOf(page([{ ...WIDE, span: 12 }]), 1440, 'w')?.bleed).toBeUndefined();
  });

  it('defaults bleed and slant to the composition, and the block\'s own value wins', () => {
    const daring = page([{ ...WIDE, span: 12 }], 'daring');
    expect(boxOf(daring, 1440, 'w')).toMatchObject({ bleed: 'both', slant: 'bottom' });
    const off = page([{ ...WIDE, span: 12, bleed: false, slant: false }], 'daring');
    expect(boxOf(off, 1440, 'w')?.bleed).toBeUndefined();
    expect(boxOf(off, 1440, 'w')?.slant).toBeUndefined();
    expect(boxOf(daring, 390, 'w')?.slant).toBeUndefined();
  });

  it('cuts the edge facing the neighbour: right for the first box, left for a later one', () => {
    expect(boxOf(page([WIDE, { ...TEXT, beside: true }], 'daring'), 1440, 'w')?.slant).toBe('right');
    expect(boxOf(page([TEXT, { ...WIDE, beside: true }], 'daring'), 1440, 'w')?.slant).toBe('left');
  });

  it('serialises bleed and slant after fontSize', () => {
    expect(serializeLayout(solve(page([{ ...WIDE, span: 12 }], 'daring')))).toContain('"col":0,"span":12,"bleed":"both","slant":"bottom"}');
  });
});

describe('hero', () => {
  it('validates its limits and sits beside a picture in one row from 8 columns', () => {
    expect(validatePage(page([HERO]))).toEqual([]);
    expect(validatePage(page([{ ...HERO, labels: ['a', 'b', 'c', 'd'] } as Block])).length).toBeGreaterThan(0);
    const hero = page([HERO, { ...IMAGE, beside: true }]);
    expect(rows(hero, 1440)).toEqual([expect.stringMatching(/^h,i/)]);
    expect(rows(hero, 390)).toEqual(['h', 'i']);
  });

  it('sets the title in the display font, so the font pairing changes its height', () => {
    const title = 'Single origin beans roasted every Tuesday and posted fresh to your door anywhere in the country';
    const height = (display: string) => solveAt({ ...page([{ ...HERO, title, labels: [] } as Block]), fonts: { display, body: 'inter' } }, 390).rows[0]?.height;
    expect(height('space-grotesk')).toBeGreaterThan(height('inter') ?? Infinity);
  });
});

describe('composition and variants are deterministic', () => {
  it('changes the arrangement with the composition, the same way every time', () => {
    const blocks = [WIDE, TEXT, IMAGE, { ...TEXT, id: 't2' }];
    const layouts = (['calm', 'lively', 'daring'] as const).map((c) => serializeLayout(solve(page(blocks, c))));
    expect(new Set(layouts).size).toBe(3);
    expect(serializeLayout(solve(page(blocks, 'daring')))).toBe(layouts[2]);
  });

  it('changes only the rows a block with a variant starts', () => {
    const blocks: Block[] = [{ ...IMAGE }, { ...TEXT, beside: true }, { id: 'h2', kind: 'heading', level: 2, text: 'Next' }, { ...WIDE }, { ...TEXT, id: 't2', beside: true }];
    const base = solveAt(page(blocks), 1440).rows;
    const tried = [0, 1, 2, 3].map((variant) => solveAt(page(blocks.map((b) => (b.id === 'w' ? { ...b, variant } : b))), 1440).rows);
    for (const rowsOf of tried) expect(rowsOf.slice(0, 2)).toEqual(base.slice(0, 2));
  });

  it('gives back the identical layout after insert then delete, in every composition', () => {
    for (const composition of ['calm', 'lively', 'daring'] as const) {
      const next = seededRandom(31);
      const mix = { headings: 0.1, images: 0.4, composites: 0.3, bounds: 0, hints: 0.4 };
      const solver = createSolver(page(Array.from({ length: 40 }, (_, i) => randomBlock(next, `b${i}`, mix)), composition));
      const original = serializeLayout(solver.layout());
      for (const index of [0, 7, 20, 40]) {
        solver.insert(index, randomBlock(next, `n${index}`, mix));
        expect(serializeLayout(solver.delete(index).layout), `${composition} at ${index}`).toBe(original);
      }
    }
  });
});
