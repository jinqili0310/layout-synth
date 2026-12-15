/** Layout hints (SPEC 2.6): beside, span and variant are costs only; they move the optimum, never feasibility. */
import { describe, expect, it } from 'vitest';
import { LayoutError, createSolver, serializeLayout, solve, solveAt, validatePage, type Block, type LayoutPage } from '../src/index';

const LONG = 'Small teams ship better software when every change is reviewed and tested before it reaches the people who depend on it every day.';
const BLOCKS: Block[] = [
  { id: 'h', kind: 'heading', level: 2, text: 'Why it works' },
  { id: 'a', kind: 'text', text: LONG },
  { id: 'b', kind: 'text', text: LONG },
  { id: 'n', kind: 'number', value: '120', label: 'Teams on board' },
  { id: 'c', kind: 'card', title: 'Fast', text: 'It ships every day.' },
];

function page(blocks: Block[] = BLOCKS, variant?: number): LayoutPage {
  return { format: 'layout-page/1', heuristic: { kind: 'golden' }, ...(variant === undefined ? {} : { variant }), blocks };
}

function hinted(id: string, hint: { beside?: boolean; span?: number }): Block[] {
  return BLOCKS.map((block) => (block.id === id && block.kind !== 'heading' ? { ...block, ...hint } : block));
}

/** The rows at w as "lane:block/span,..." strings, "lane~split:..." for a ratio row (SPEC 3.6). */
function rows(input: LayoutPage, w: number): string[] {
  return solveAt(input, w).rows.map((row) => `${row.lane}${row.split ? `~${row.split}` : ''}:${row.boxes.map((box) => `${box.block}/${box.span}`).join(',')}`);
}

const startsRow = (input: LayoutPage, w: number, id: string) => rows(input, w).some((row) => row.split(':')[1]?.startsWith(`${id}/`));

/** Paragraphs only: no block has a default span (3.7) that already pairs it with a neighbour. */
const TEXTS: Block[] = BLOCKS.slice(0, 3).concat({ id: 'd', kind: 'text', text: LONG });
const besideB = TEXTS.map((block) => (block.id === 'b' ? { ...block, beside: true } : block));

describe('beside', () => {
  it('pulls a block into the previous block\'s row at 8 and 12 columns', () => {
    for (const w of [800, 1440]) {
      expect(startsRow(page(TEXTS), w, 'b')).toBe(true);
      expect(startsRow(page(besideB), w, 'b')).toBe(false);
    }
  });

  it('is ignored on phones, where blocks stack', () => {
    expect(rows(page(hinted('b', { beside: true })), 400)).toEqual(rows(page(), 400));
  });
});

describe('span', () => {
  it('moves a box toward its preferred share of the width', () => {
    const plain = rows(page(), 1440);
    expect(plain).toContain('wide~1:b/5,n/3');
    expect(rows(page(hinted('n', { span: 8 })), 1440)).toContain('full~-1:b/5,n/7');
    expect(rows(page(hinted('a', { span: 12 })), 1440)).toContain('full:a/12');
  });
});

describe('variant', () => {
  it('gives distinct layouts that are each valid and deterministic', () => {
    const richer = BLOCKS.concat({ id: 'i', kind: 'image', src: 'i.jpg', aspect: [4, 3] }, { id: 'e', kind: 'text', text: LONG });
    const layouts = [0, 1, 2, 3].map((v) => serializeLayout(solve(page(richer, v))));
    expect(new Set(layouts).size).toBeGreaterThan(2);
    expect(serializeLayout(solve(page(richer, 2)))).toBe(layouts[2]);
    expect(layouts[0]).toBe(serializeLayout(solve(page(richer))));
  });

  it('is kept by edits, which still equal a full solve and undo to the identical layout', () => {
    const solver = createSolver(page(BLOCKS, 3));
    const original = serializeLayout(solver.layout());
    const result = solver.insert(2, { id: 'x', kind: 'text', text: 'Added beside.', beside: true, span: 4 });
    expect(solver.page.variant).toBe(3);
    expect(serializeLayout(result.layout)).toBe(serializeLayout(solve(solver.page)));
    expect(serializeLayout(solver.delete(2).layout)).toBe(original);
  });
});

describe('validation', () => {
  const rules = (input: unknown) => validatePage(input).map((issue) => issue.rule);

  it('rejects hints out of range or on headings', () => {
    expect(rules(page(hinted('a', { span: 0 })))).toEqual(['block.span']);
    expect(rules(page(hinted('a', { span: 13 })))).toEqual(['block.span']);
    expect(rules({ ...page(), blocks: [{ ...BLOCKS[1], beside: 'yes' }] })).toEqual(['block.beside']);
    expect(rules({ ...page(), blocks: [{ ...BLOCKS[0], beside: true }] })).toEqual(['block.shape']);
    expect(rules(page(BLOCKS, 4))).toEqual(['page.variant']);
    expect(() => createSolver(page(BLOCKS, -1))).toThrow(LayoutError);
  });
});
