/** Composite blocks (SPEC 2.5) in the verifier: the need it checks heights against, and its font and format rules. */
import { describe, expect, it } from 'vitest';
import { verify } from '../src/verify';
import type { Block, Layout, Page } from '../src/types';
import { constructAlone } from './construct';
import { firstBaseline } from '../src/checks/ratio';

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
    const kinds = ['list', 'quote', 'qa', 'menu', 'number', 'price', 'chart', 'rating', 'form', 'buttons', 'footer', 'card', 'divider', 'banner', 'image', 'text'];
    const beta = Object.fromEntries(kinds.map((kind) => [kind, firstBaseline({ kind } as Block)]));
    expect(beta).toEqual({
      list: 0, quote: 0, qa: 0, menu: 0, number: 0, price: 0, chart: 0, rating: 0, form: 0,
      buttons: 1, footer: 2, card: 4, divider: undefined, banner: undefined, image: undefined, text: 0,
    });
    expect(firstBaseline({ kind: 'steps', title: 'Book', steps: ['A'] } as Block)).toBe(0);
    expect(firstBaseline({ kind: 'steps', steps: ['A'] } as Block)).toBe(1);
  });
});
