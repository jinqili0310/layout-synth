/** Default widths (SPEC 3.7) in the verifier: the default.lane rule, its image fallback and what it leaves alone. */
import { describe, expect, it } from 'vitest';
import { presetFor, tiersAt, type LaneName } from '../src/data';
import { verify } from '../src/verify';
import type { Block, Layout, Page } from '../src/types';
import { constructAlone } from './construct';

const page = (blocks: Block[]): Page => ({ format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks });

const EVERY_KIND: Block[] = [
  { id: 'text', kind: 'text', text: 'A paragraph of plain words.' },
  { id: 'heading', kind: 'heading', level: 2, text: 'A heading' },
  { id: 'image', kind: 'image', src: 'a.jpg', aspect: [3, 2] },
  { id: 'list', kind: 'list', style: 'bulleted', items: ['One', 'Two'] },
  { id: 'quote', kind: 'quote', text: 'Neat and tidy.', cite: 'A reader' },
  { id: 'qa', kind: 'qa', question: 'Why?', answer: 'Because.' },
  { id: 'divider', kind: 'divider' },
  { id: 'buttons', kind: 'buttons', labels: ['Buy', 'Ask'] },
  { id: 'menu', kind: 'menu', brand: 'Acme', links: ['Home'] },
  { id: 'card', kind: 'card', title: 'Fast', text: 'It ships.' },
  { id: 'number', kind: 'number', value: '120', label: 'Teams' },
  { id: 'price', kind: 'price', plan: 'Pro', amount: '$9', features: ['All'] },
  { id: 'chart', kind: 'chart', title: 'Sales', bars: [{ label: 'Jan', value: 3 }] },
  { id: 'rating', kind: 'rating', question: 'How was it?' },
  { id: 'steps', kind: 'steps', steps: ['Pick', 'Pay'] },
  { id: 'form', kind: 'form', title: 'Write to us', fields: ['Name'], submit: 'Send' },
  { id: 'footer', kind: 'footer', text: 'Made here.', links: ['Terms'] },
  { id: 'banner', kind: 'banner', items: ['Free shipping'] },
  { id: 'hero', kind: 'hero', title: 'Make it neat', labels: ['Start'] },
];

/** SPEC 3.7, as the reader of the spec writes it down for the test. */
const EXPECTED: Record<string, LaneName> = {
  text: 'text', list: 'text', quote: 'text', qa: 'text', rating: 'text', card: 'text', price: 'text', number: 'text',
  image: 'wide', chart: 'wide', form: 'wide', steps: 'wide', buttons: 'wide', hero: 'wide',
  heading: 'full', menu: 'full', footer: 'full', divider: 'full', banner: 'full',
};

function codes(input: Page, layout: Layout): string[] {
  return [...new Set(verify(input, layout, { maxViolations: 1000 }).violations.map((v) => v.code))].sort();
}

/** The layout with every row of `id` at 8 or more columns moved to `lane`, spanning it whole. */
function moved(input: Page, layout: Layout, id: string, lane: LaneName): Layout {
  const tiers = tiersAt(presetFor('golden'), input.density, input.spacing);
  const copy = structuredClone(layout);
  for (const row of copy.rows) {
    const tier = tiers.find((t) => t.minWidth <= row.from && row.from <= t.maxWidth);
    const box = row.boxes[0];
    if (!tier || !box || box.block !== id || tier.columns < 8) continue;
    row.lane = lane;
    Object.assign(box, { col: tier.lanes[lane].first, span: tier.lanes[lane].last - tier.lanes[lane].first + 1 });
  }
  return copy;
}

describe('default.lane', () => {
  const every = page(EVERY_KIND);
  const alone = constructAlone(every);

  it('passes L*, which puts each lone block in its default lane at 8 and 12 columns and in text on phones', () => {
    expect(codes(every, alone)).toEqual([]);
    for (const row of alone.rows) {
      const id = row.boxes[0]?.block ?? '';
      const standsAlone = ['heading', 'menu', 'footer', 'divider', 'banner'].includes(id);
      const expected = row.from < 560 && !standsAlone ? 'text' : EXPECTED[id];
      expect(`${id}@${row.from}:${row.lane}`).toBe(`${id}@${row.from}:${expected}`);
    }
  });

  it('reports a lone block with no span outside its default lane, and only at 8 or more columns', () => {
    // L* of the page where the block has a span puts it in the text lane, with heights right for that lane.
    const spanned = (id: string) => constructAlone(page(EVERY_KIND.map((b) => (b.id === id ? { ...b, span: 6 } : b))));
    for (const id of ['buttons', 'chart', 'form']) {
      const report = verify(every, spanned(id), { maxViolations: 1000 });
      expect(report.violations.map((v) => [v.code, v.block, v.from, v.to])).toEqual([['default.lane', id, 560, 2560]]);
    }
    // An un-resized divider or banner stands alone (3.3): out of the full lane it is alone.row, not default.lane too.
    expect(codes(every, moved(every, alone, 'divider', 'text'))).toEqual(['alone.row']);
    expect(codes(every, moved(every, alone, 'banner', 'wide'))).toEqual(['alone.row']);
  });

  it('leaves a resized block (one with a span) in whatever lane its rows take', () => {
    const resized = page(EVERY_KIND.map((b) => (b.id === 'divider' ? { ...b, span: 6 } : b)));
    expect(codes(resized, moved(resized, alone, 'divider', 'text'))).toEqual([]);
  });

  it('lets an image take the text lane only where it cannot fit the wide lane alone', () => {
    const lanes = (input: Page) => constructAlone(input).rows.map((row) => `${row.from}-${row.to}:${row.lane}`);
    // Past maxWidth: the wide lane is wider than 720 px from 1210 px up.
    const capped = page([{ id: 'p', kind: 'image', src: 'p.jpg', aspect: [3, 2], maxWidth: 720 }]);
    expect(codes(capped, constructAlone(capped))).toEqual([]);
    expect(lanes(capped)).toEqual(['320-559:text', '560-1023:wide', '1024-1209:wide', '1210-2560:text']);
    // Above the landscape-phone cap: a square image is too tall for the 8-column wide lane from 568 to 932 px.
    const square = page([{ id: 'p', kind: 'image', src: 'p.jpg', aspect: [1, 1], cropTolerance: 10 }]);
    expect(codes(square, constructAlone(square))).toEqual([]);
    expect(lanes(square)).toEqual(['320-559:text', '560-567:wide', '568-932:text', '933-1023:wide', '1024-2560:wide']);
    // The same rows for the image without maxWidth: it fits the wide lane there, so the text rows are wrong.
    const free = page([{ id: 'p', kind: 'image', src: 'p.jpg', aspect: [3, 2] }]);
    const report = verify(free, constructAlone(capped), { maxViolations: 1000 });
    expect(report.violations.map((v) => [v.code, v.from, v.to])).toEqual([['default.lane', 1210, 2560]]);
  });
});
