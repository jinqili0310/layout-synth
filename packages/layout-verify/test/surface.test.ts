/** Surfaces (SPEC 2.5, 3.7 and 6.5) in the verifier: card icons, footer columns, surface slack and run spans. */
import { describe, expect, it } from 'vitest';
import { needOf } from '../src/checks/geometry';
import { verify } from '../src/verify';
import type { Block, Layout, Page } from '../src/types';
import { constructAlone } from './construct';

const GRID_12 = { columns: 12, gutter: 24 };

function needPx(block: Block, width: number, grid?: { columns: number; gutter: number }): number {
  const need = needOf(block);
  if (!need) throw new Error(`${block.id} has no need`);
  return need(16, width, 24, grid).lines * 24;
}

const page = (blocks: Block[]): Page => ({ format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks });

function codes(input: Page, layout: Layout): string[] {
  return [...new Set(verify(input, layout).violations.map((v) => v.code))].sort();
}

const cards: Block[] = [{ id: 'c1', kind: 'card', title: 'Beans', text: 'Fresh.' }, { id: 'c2', kind: 'card', title: 'Cups', text: 'Clean.' }];

/** The two cards side by side at 12 columns, 3 + 3 of the text lane, `height` px tall; alone in their own rows elsewhere. */
function sideBySide(blocks: Block[], height: number, spans: [number, number] = [3, 3]): Layout {
  const layout = constructAlone(page(blocks));
  const wide = layout.rows.filter((row) => row.from === 1024);
  const [first, second] = wide;
  if (!first || !second) throw new Error('two rows at 12 columns expected');
  first.height = [[1024, height]];
  first.boxes = [{ block: 'c1', col: 3, span: spans[0], fontSize: 16 }, { block: 'c2', col: 3 + spans[0], span: spans[1], fontSize: 16 }];
  layout.rows = layout.rows.filter((row) => row !== second);
  return layout;
}

describe('surfaces in the verifier', () => {
  // 'Fresh roasted beans' at W = 220: measure 220 - 3*16 - 1 = 171 holds it on one line; with an icon the
  // measure is 220 - 5*16 - 1 = 139 and it breaks in two. Parts: space(1), title, lines('Weekly.', 3), space(1).
  it('insets a card title by the icon only when the card has one', () => {
    const card: Block = { id: 'c', kind: 'card', title: 'Fresh roasted beans', text: 'Weekly.' };
    expect(needPx(card, 220)).toBe(4 * 24);
    expect(needPx({ ...card, icon: 'bean' }, 220)).toBe(5 * 24);
  });

  // Brand + text is 2 lines, the Shop column title + 2 links 3, the Help column 1: side by side 3, stacked
  // 2 + 1 + 3 + 1 + 1 = 8, each between space(1) padding; the note adds a rule line and its own line.
  const footer: Block = { id: 'f', kind: 'footer', brand: 'Fernwood', text: 'Open daily.', linksTitle: 'Shop', links: ['Beans', 'Cups'], help: ['FAQ'] };
  it('lays a footer\'s columns side by side at 8 or more columns and stacks them on phones', () => {
    expect(needPx(footer, 1000, GRID_12)).toBe(7 * 24);
    expect(needPx(footer, 1000, { columns: 4, gutter: 16 })).toBe(12 * 24);
    expect(needPx(footer, 1000)).toBe(12 * 24);
    expect(needPx({ ...footer, note: '© 2026 Fernwood' }, 1000, GRID_12)).toBe(9 * 24);
  });

  it('stacks the columns when a column word overflows its six or three twelfths', () => {
    const long: Block = { ...footer, help: ['Shipping'], helpTitle: 'Wwwwwwwwww' };
    expect(needPx(long, 400, GRID_12)).toBe(needPx(long, 400));
  });

  it('passes the all-alone layout of a run of cards, each at its exact need', () => {
    expect(verify(page(cards), constructAlone(page(cards))).violations).toEqual([]);
  });

  // Each card needs 4 lines (96 px) at every 12-column width; the row is two lines taller.
  it('lets cards side by side leave two lines of slack, but a lone card only one', () => {
    expect(codes(page(cards), sideBySide(cards, 96 + 48))).toEqual([]);
    expect(codes(page(cards), sideBySide(cards, 96 + 72))).toEqual(['dead.slack']);
    const alone = constructAlone(page(cards));
    for (const row of alone.rows) if (row.from === 1024 && row.boxes[0]?.block === 'c1') row.height = [[1024, 96 + 48]];
    expect(codes(page(cards), alone)).toEqual(['dead.slack']);
  });

  it('does not extend the slack to a card beside text', () => {
    const mixed: Block[] = [cards[0] as Block, { id: 'c2', kind: 'text', text: 'Fresh beans every week.' }];
    const report = verify(page(mixed), sideBySide(mixed, 96 + 48));
    expect(report.violations.map((v) => [v.code, v.block])).toContainEqual(['dead.slack', 'c1']);
  });

  it('reports a run member whose span differs from the first member\'s (run.span)', () => {
    const report = verify(page(cards), sideBySide(cards, 96, [2, 4]));
    expect(report.violations.map((v) => [v.code, v.block, v.from, v.to])).toContainEqual(['run.span', 'c2', 1024, 2560]);
  });

  it('ends a run at a block with a span of its own', () => {
    const resized: Block[] = [cards[0] as Block, { ...(cards[1] as Block), span: 8 } as Block];
    expect(verify(page(resized), sideBySide(resized, 96, [2, 4])).violations.map((v) => v.code)).not.toContain('run.span');
  });
});
