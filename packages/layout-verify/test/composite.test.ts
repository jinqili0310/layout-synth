/** Composite blocks (SPEC 2.5) in the verifier: the need it checks heights against, and its font and format rules. */
import { describe, expect, it } from 'vitest';
import { verify } from '../src/verify';
import type { Block, Layout, Page } from '../src/types';
import { constructAlone } from './construct';
import { firstBaseline } from '../src/checks/ratio';
import { needOf } from '../src/checks/geometry';

/** Need in px at s = 16, L = 24 (every preset's text tier), from the parts table of SPEC 2.5. */
function needPx(block: Block, width: number): number {
  const need = needOf(block);
  if (!need) throw new Error(`${block.id} has no need`);
  return need(16, width, 24).lines * 24;
}

const page = (blocks: Block[]): Page => ({ format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks });

function codes(input: Page, layout: Layout): string[] {
  return [...new Set(verify(input, layout, { maxViolations: 1000 }).violations.map((v) => v.code))].sort();
}

function withRows(layout: Layout, change: (row: Layout['rows'][number]) => void): Layout {
  const copy = structuredClone(layout);
  copy.rows.forEach(change);
  return copy;
}

describe('composite blocks in the verifier', () => {
  const list = page([{ id: 'l', kind: 'list', style: 'bulleted', items: ['One short item', 'Two'] }]);
  const alone = constructAlone(list);

  it('passes the all-alone layout, whose heights are the need', () => {
    expect(codes(list, alone)).toEqual([]);
    expect(alone.rows.every((row) => row.height.every(([, h]) => h === 48))).toBe(true);
  });

  it('reports a box shorter than its need, and one more than a line taller', () => {
    expect(codes(list, withRows(alone, (row) => { row.height = [[row.from, 24]]; }))).toEqual(['clip.text']);
    expect(codes(list, withRows(alone, (row) => { row.height = [[row.from, 96]]; }))).toEqual(['dead.slack']);
    expect(codes(list, withRows(alone, (row) => { row.height = [[row.from, 72]]; }))).toEqual([]);
  });

  it('reports a chip wider than a one-column box as clip.word', () => {
    const buttons = page([{ id: 'b', kind: 'buttons', labels: ['Contact us'] }]);
    const narrow = withRows(constructAlone(buttons), (row) => {
      const box = row.boxes[0];
      if (box) box.span = 1;
      row.lane = 'full';
      row.height = [[row.from, 400]];
    });
    expect(codes(buttons, narrow)).toContain('clip.word');
  });

  it('keeps menu bars and footers alone in the full lane (alone.row)', () => {
    const bars = page([
      { id: 'm', kind: 'menu', brand: 'Acme', links: ['Home', 'About'] },
      { id: 'f', kind: 'footer', text: 'Made here.', links: ['Terms'] },
    ]);
    const layout = constructAlone(bars);
    expect(codes(bars, layout)).toEqual([]);
    expect(codes(bars, withRows(layout, (row) => { row.lane = 'text'; }))).toContain('alone.row');
  });

  it('expects the text size on composite boxes', () => {
    expect(codes(list, withRows(alone, (row) => { const box = row.boxes[0]; if (box) box.fontSize = 20; }))).toEqual(['snap.font']);
    expect(codes(list, withRows(alone, (row) => { const box = row.boxes[0]; if (box) delete box.fontSize; }))).toEqual(['layout.format']);
  });

  it('applies the label and display word limits', () => {
    const report = verify(page([
      { id: 'n', kind: 'number', value: 'WWWWWW', label: 'x' },
      { id: 'm', kind: 'menu', brand: 'WWWWWWWWWWW', links: [] },
    ]), { format: 'layout/2', frames: [], rows: [] });
    expect(report.violations.filter((v) => v.code === 'input.limit').map((v) => v.block).sort()).toEqual(['m', 'n']);
  });

  it('starts the first line of text where SPEC 2.5 says, in half lines', () => {
    const kinds = ['list', 'quote', 'qa', 'menu', 'number', 'price', 'chart', 'rating', 'form', 'buttons', 'footer', 'card', 'divider', 'banner', 'hero', 'image', 'text'];
    const beta = Object.fromEntries(kinds.map((kind) => [kind, firstBaseline({ kind } as Block)]));
    expect(beta).toEqual({
      list: 0, quote: 0, qa: 0, menu: 0, number: 0, price: 2, chart: 0, rating: 0, form: 0,
      buttons: 1, footer: 4, card: 2, divider: undefined, banner: undefined, hero: undefined, image: undefined, text: 0,
    });
    expect(firstBaseline({ kind: 'steps', title: 'Book', steps: ['A'] } as Block)).toBe(0);
    expect(firstBaseline({ kind: 'steps', steps: ['A'] } as Block)).toBe(1);
  });

  // Worked by hand from SPEC 2.5 and 4 with font-metrics.json: U = 2048, so a run of u units fits a box of
  // width W at s = 16 when u * 16 <= (W - 1) * 2048, i.e. u / 128 <= W - 1. Space between chips is U.
  describe('need worked by hand', () => {
    // chips(['Go', 'Buy'], 1): Go 1528+1228 = 2756, Buy 1340+1211+1151 = 3702, each + 2U = 6852 and 7798.
    // One row is 6852 + 2048 + 7798 = 16698 units = 130.45 px: fits at W = 132 (2 lines), not at 131 (two rows, 4).
    const buttons: Block = { id: 'b', kind: 'buttons', labels: ['Go', 'Buy'] };
    it.each([[132, 48], [131, 96]])('buttons at W = %i need %i px', (width, px) => {
      expect(needPx(buttons, width)).toBe(px);
    });

    // chips(['Acme', 'Home', 'About'], 0) + space(1): 5571 + 2048 + 5738 + 2048 + 5776 = 21181 units = 165.48 px.
    // W = 167: one row, 1 + 1 lines; W = 166: About wraps, 2 + 1 lines.
    const menu: Block = { id: 'm', kind: 'menu', brand: 'Acme', links: ['Home', 'About'] };
    it.each([[167, 48], [166, 72]])('menu at W = %i needs %i px', (width, px) => {
      expect(needPx(menu, width)).toBe(px);
    });

    // lines('Sales', 0) is one line (5235 units = 40.9 px), then plot = min(12, max(4, floor(W / 72))), then space(1).
    // W = 200: floor = 2, clamped up to 4 -> 6 lines. W = 600: 8 -> 10 lines. W = 1000: 13, clamped down to 12 -> 14 lines.
    const chart: Block = { id: 'c', kind: 'chart', title: 'Sales', bars: [{ label: 'Q1', value: 3 }] };
    it.each([[200, 144], [600, 240], [1000, 336]])('chart at W = %i needs %i px', (width, px) => {
      expect(needPx(chart, width)).toBe(px);
    });

    // space(1), lines('Pro', 3) 1, display('$9', 3) 2, lines('per month', 3)?, space(1) before the features,
    // lines(feature, 4) 1 each, space(1). 'per month' = 9908 units = 77.4 px, against a measure of W - 3*16 - 1:
    // W = 300: one line, 1+1+2+1+1+1+1+1 = 9 lines. W = 120 (measure 71): two lines, 10. '$9' at 2s is 40.4 px, fits both.
    const price: Block = { id: 'p', kind: 'price', plan: 'Pro', amount: '$9', period: 'per month', features: ['Email', 'Name'] };
    it.each([[300, 216], [120, 240]])('price at W = %i needs %i px', (width, px) => {
      expect(needPx(price, width)).toBe(px);
    });

    // lines('Profile', 0) 1 (6251 units = 48.8 px), space(3) per field, chips(['Send'], 1) 2 (4972 + 4096 units = 70.8 px).
    // Two fields at W = 300: 1 + 3 + 3 + 2 = 9 lines.
    it('form at W = 300 needs 216 px', () => {
      expect(needPx({ id: 'f', kind: 'form', title: 'Profile', fields: ['Name', 'Email'], submit: 'Send' }, 300)).toBe(216);
    });
  });
});
