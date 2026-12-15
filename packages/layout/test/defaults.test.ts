/** Default widths (SPEC 3.7) in the solver: default lanes of lone blocks, default spans, and the stand-alone bands. */
import { describe, expect, it } from 'vitest';
import { defaultLane, solveAt, type Block, type LayoutPage } from '../src/index';

const TEXT = 'Small teams ship better software when every change is reviewed and tested before it reaches the people who depend on it.';
const HEAD: Block = { id: 'h', kind: 'heading', level: 2, text: 'Below the heading' };
const page = (blocks: Block[]): LayoutPage => ({ format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks });
const rows = (input: LayoutPage, w: number) => solveAt(input, w).rows.map((row) => `${row.lane}:${row.boxes.map((b) => `${b.block}/${b.span}`).join(',')}`);

const LONE: Block[] = [
  { id: 'divider', kind: 'divider' },
  { id: 'banner', kind: 'banner', items: ['Free shipping'] },
  { id: 'buttons', kind: 'buttons', labels: ['Buy', 'Ask'] },
  { id: 'chart', kind: 'chart', title: 'Sales', bars: [{ label: 'Jan', value: 3 }] },
  { id: 'quote', kind: 'quote', text: 'Neat and tidy.', cite: 'A reader' },
  { id: 'card', kind: 'card', title: 'Fast', text: 'It ships.' },
];

describe('default widths', () => {
  it('puts a lone block with no span in its kind\'s default lane at 8 and 12 columns', () => {
    for (const block of LONE) {
      for (const w of [820, 1440]) {
        const lone = rows(page([HEAD, block]), w)[1];
        expect(`${block.kind}@${w} ${lone}`).toMatch(new RegExp(`^${block.kind}@${w} ${defaultLane(block.kind)}:${block.id}/\\d+$`));
      }
    }
  });

  it('keeps an un-resized divider or banner alone in the full lane beside text, and lets a resized one pair', () => {
    const blocks: Block[] = [HEAD, { id: 'a', kind: 'text', text: TEXT }, { id: 'd', kind: 'divider', beside: true }, { id: 'b', kind: 'banner', items: ['Open late'], beside: true }];
    expect(rows(page(blocks), 1440).slice(1)).toEqual(['text:a/6', 'full:d/12', 'full:b/12']);
    const resized = blocks.map((b) => (b.id === 'd' ? { ...b, span: 4 } : b));
    expect(rows(page(resized), 1440)[1]).toMatch(/,d\/\d+$/);
  });

  it('sets cards in thirds and big numbers in quarters beside each other', () => {
    const cards: Block[] = [1, 2, 3].map((i) => ({ id: `c${i}`, kind: 'card', title: `Card ${i}`, text: 'It ships.' }));
    const numbers: Block[] = [1, 2, 3, 4].map((i) => ({ id: `n${i}`, kind: 'number', value: `${i}0`, label: 'Teams' }));
    expect(rows(page(cards), 1440)).toEqual(['full:c1/4,c2/4,c3/4']);
    expect(rows(page(numbers), 1440)).toEqual(['full:n1/3,n2/3,n3/3,n4/3']);
  });
});
