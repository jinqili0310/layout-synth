/** Positions drawn by the editor: SPEC 5.1 geometry over the solver's layout. */
import { frameAt, presetFor, solve, type Block, type LayoutPage } from '@layout-synth/layout';
import { fuzzPage } from '@layout-synth/layout/fuzz';
import { describe, expect, it } from 'vitest';
import { compositeMarks } from '../src/model/compositeMarks';
import { boxesInView, placeLayout } from '../src/model/geometry';

function placed(page: LayoutPage, w: number) {
  const layout = solve(page);
  const blocks = new Map<string, Block>(page.blocks.map((b) => [b.id, b]));
  return placeLayout(layout, blocks, page, w);
}

describe('placeLayout', () => {
  const page = fuzzPage(5, 3, 60);

  it.each([320, 560, 918, 1024, 2560])('keeps boxes inside the content width, rows stacked with the tier gaps, at %i px', (w) => {
    const placement = placed(page, w);
    const frame = frameAt(presetFor(page.heuristic, page.density), w);
    const blocks = new Map(page.blocks.map((b) => [b.id, b]));
    const rowTops = [...new Set(placement.boxes.map((b) => b.y))];
    expect(placement.boxes).toHaveLength(page.blocks.length);
    for (const box of placement.boxes) {
      expect(box.x).toBeGreaterThanOrEqual(frame.tier.margin);
      expect(box.x + box.width).toBeLessThanOrEqual(w - frame.tier.margin);
    }
    for (let r = 1; r < rowTops.length; r++) {
      const above = placement.boxes.find((b) => b.y === rowTops[r - 1]);
      const first = placement.boxes.find((b) => b.y === rowTops[r]);
      if (!above || !first) throw new Error('row without boxes');
      const gap = blocks.get(first.id)?.kind === 'heading' ? frame.tier.sectionGap : frame.tier.rowGap;
      expect(first.y).toBe(above.y + above.height + gap);
    }
    expect(placement.rows).toBe(rowTops.length);
  });

  it('gives every text and composite box the line height of its tier', () => {
    const placement = placed(page, 375);
    const frame = frameAt(presetFor(page.heuristic, page.density), 375);
    const texts = placement.boxes.filter((b) => b.kind !== 'image' && b.kind !== 'heading');
    expect(texts.length).toBeGreaterThan(0);
    expect(texts.every((b) => b.lineHeight === frame.tier.textLineHeight)).toBe(true);
    expect(placement.boxes.filter((b) => b.kind === 'image').every((b) => b.fontSize === undefined)).toBe(true);
  });
});

describe('section openers and insets (SPEC 3.4, 3.8)', () => {
  const site: LayoutPage = {
    format: 'layout-page/1',
    heuristic: { kind: 'golden' },
    blocks: [
      { id: 'menu', kind: 'menu', brand: 'Acme', links: ['Home', 'About'] },
      { id: 'lead', kind: 'text', text: 'The first row after the menu opens the site-top section.' },
      { id: 'more', kind: 'text', text: 'A row inside the section keeps the row gap.' },
      { id: 'ticker', kind: 'banner', items: ['Free delivery', 'Roasted to order'] },
      { id: 'foot', kind: 'footer', text: 'Made with layout-synth.', links: ['Privacy'] },
    ],
  };

  it.each([390, 820, 1440])('puts the section gap after a menu bar and before a footer, at %i px', (w) => {
    const placement = placed(site, w);
    const { tier } = placement.frame;
    const gapBefore = (id: string) => placement.bands.find((band) => placement.boxes.some((b) => b.id === id && b.y === band.y));
    expect(gapBefore('lead')).toMatchObject({ gap: tier.sectionGap, section: true });
    expect(gapBefore('more')).toMatchObject({ gap: tier.rowGap, section: false });
    expect(gapBefore('foot')).toMatchObject({ gap: tier.sectionGap, section: true });
  });

  it.each([[390, 16], [820, 24], [1440, 24]])('draws a moving banner\'s track the tier\'s inset in from both ends, at %i px', (w, inset) => {
    const box = placed(site, w).boxes.find((b) => b.id === 'ticker');
    const block = site.blocks.find((b) => b.id === 'ticker');
    if (!box || block?.kind !== 'banner') throw new Error('no banner');
    expect(box.inset).toBe(inset);
    const track = compositeMarks(block, 16, box.lineHeight ?? 24, box.width, box.height, undefined, { inset: box.inset }).find((m) => m.cls === 'lc-banner-track');
    expect(track).toMatchObject({ left: inset, width: box.width - 2 * inset });
  });
});

describe('boxesInView', () => {
  it('returns exactly the boxes overlapping the range', () => {
    const { boxes } = placed(fuzzPage(9, 1, 120), 1280);
    const top = 1500;
    const bottom = 3200;
    const expected = boxes.filter((b) => b.y + b.height >= top && b.y <= bottom);
    expect(expected.length).toBeGreaterThan(0);
    expect(boxesInView(boxes, top, bottom)).toEqual(expected);
  });
});
