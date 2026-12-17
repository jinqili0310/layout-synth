/**
 * Surfaces in the solver (SPEC 2.5, 3.7 and 6.5): runs of matching cards keep one span at every width, rows of
 * surfaces may share a height, a footer's columns sit on the grid, and edits near a run match a full solve.
 */
import { verify } from '@layout-synth/layout-verify';
import { describe, expect, it } from 'vitest';
import { compositeNeed, compositeParts, createSolver, serializeLayout, solve, type Block, type LayoutPage } from '../src/index';

const page = (blocks: Block[]): LayoutPage => ({ format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks });

const card = (id: string, title: string, text: string): Block => ({ id, kind: 'card', title, text });
const price = (id: string, amount: string, features: string[]): Block => ({ id, kind: 'price', plan: 'Gift card', amount, features });

const giftCards: Block[] = [
  { id: 'h', kind: 'heading', level: 2, text: 'Gift cards' },
  price('p25', '$25', ['A bag of beans']),
  price('p50', '$50', ['Two bags of beans', 'A brew guide']),
  price('p100', '$100', ['Four bags of beans', 'A brew guide', 'A cupping class']),
];

const WIDTHS = [390, 820, 1024, 1440, 1920];

/** The spans of the boxes of `ids` at width w, in page order. */
function spansAt(blocks: Block[], w: number, ids: readonly string[]): number[] {
  const solution = createSolver(page(blocks)).at(w);
  const spans = new Map(solution.rows.flatMap((row) => row.boxes.map((box) => [box.block, box.span] as const)));
  return ids.map((id) => spans.get(id) ?? -1);
}

describe('runs of matching surfaces', () => {
  it.each(WIDTHS)('gives the three gift cards one span at %i px', (w) => {
    const spans = spansAt(giftCards, w, ['p25', 'p50', 'p100']);
    expect(new Set(spans).size).toBe(1);
  });

  it('puts three gift cards three across at 1440 px', () => {
    expect(spansAt(giftCards, 1440, ['p25', 'p50', 'p100'])).toEqual([4, 4, 4]);
  });

  it.each(WIDTHS)('keeps five cards on one span at %i px, a lone card on a wrapped row included', (w) => {
    const cards = Array.from({ length: 5 }, (_, i) => card(`c${i}`, `Card ${i}`, 'Fresh beans roasted every week in small batches.'));
    expect(new Set(spansAt(cards, w, cards.map((c) => c.id))).size).toBe(1);
  });

  it('lets a run held whole by one row share any span, so a section variant can set it beside a quote', () => {
    const blocks: Block[] = [
      { id: 'h', kind: 'heading', level: 2, text: 'Why it tastes better', variant: 2 },
      { id: 'a', kind: 'number', value: '48h', label: 'From our roaster to your door', variant: 2 },
      { id: 'b', kind: 'number', value: '6', label: 'Farms we buy from directly, every year', beside: true, variant: 2 },
      { id: 'q', kind: 'quote', text: 'The best coffee on this side of the river, and they remember your order.', cite: 'Priya', variant: 2 },
    ];
    const row = createSolver(page(blocks)).at(1440).rows.find((r) => r.boxes.some((box) => box.block === 'a'));
    expect(row?.boxes.map((box) => `${box.block}/${box.span}`)).toEqual(['a/4', 'b/4', 'q/4']);
    expect(verify(page(blocks), solve(page(blocks))).violations).toEqual([]);
  });

  it('lets a card with a span of its own leave the run', () => {
    const blocks = [card('a', 'One', 'x'), card('b', 'Two', 'y'), { ...card('c', 'Three', 'z'), span: 12 } as Block];
    const layout = solve(page(blocks));
    expect(verify(page(blocks), layout).violations).toEqual([]);
  });

  it('passes the verifier on pages of runs in every kind', () => {
    const numbers = Array.from({ length: 6 }, (_, i): Block => ({ id: `n${i}`, kind: 'number', value: `${i + 1}0`, label: 'cups a day' }));
    for (const blocks of [giftCards, numbers, [...giftCards, ...numbers]]) {
      expect(verify(page(blocks), solve(page(blocks))).violations).toEqual([]);
    }
  });
});

describe('edits next to a run', () => {
  it('matches a full solve after inserting, deleting and updating run members', () => {
    const solver = createSolver(page(giftCards));
    const steps = [
      () => solver.insert(4, price('p200', '$200', ['Eight bags'])),
      () => solver.insert(1, { id: 't', kind: 'text', text: 'Give the gift of coffee.' }),
      () => solver.delete(1),
      () => solver.update(2, price('p50', '$55', ['Two bags of beans'])),
      () => solver.move(4, 1),
      () => solver.delete(3),
    ];
    for (const [i, step] of steps.entries()) {
      const { layout } = step();
      expect(serializeLayout(layout), `step ${i}`).toBe(serializeLayout(solve(solver.page)));
    }
  });
});

describe('surface parts', () => {
  const L = 24;
  it('reserves no icon slot unless the card has an icon', () => {
    const plain = card('c', 'Fresh roasted beans', 'Weekly.');
    if (plain.kind !== 'card') throw new Error('card expected');
    expect(compositeNeed(compositeParts(plain), 16, L, 220)).toBe(4 * L);
    expect(compositeNeed(compositeParts({ ...plain, icon: 'bean' }), 16, L, 220)).toBe(5 * L);
  });

  it('sets a footer\'s columns side by side at 12 columns and stacks them at 4', () => {
    const footer: Block = { id: 'f', kind: 'footer', brand: 'Fernwood', text: 'Open daily.', linksTitle: 'Shop', links: ['Beans', 'Cups'], help: ['FAQ'] };
    if (footer.kind !== 'footer') throw new Error('footer expected');
    const parts = compositeParts(footer);
    expect(compositeNeed(parts, 16, L, 1000, { columns: 12, gutter: 24 })).toBe(7 * L);
    expect(compositeNeed(parts, 16, L, 1000, { columns: 4, gutter: 16 })).toBe(12 * L);
  });
});
