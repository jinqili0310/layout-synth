/** Menu bar arrangements in the verifier (SPEC 2.5 "Menu bar arrangements"): lines, the collapse, input and red cases. */
import { describe, expect, it } from 'vitest';
import { DEFAULT_PAGE_FONTS } from '../src/data';
import { needOf } from '../src/checks/geometry';
import { menuKeepsArrangement } from '../src/checks/navbar';
import { verify } from '../src/verify';
import type { Block, CompositeBlock, Page } from '../src/types';

type Menu = Extract<CompositeBlock, { kind: 'menu' }>;
import { constructAlone } from './construct';

const page = (blocks: Block[]): Page => ({ format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks });
const menu: Block = { id: 'm', kind: 'menu', brand: 'Fernwood Coffee', links: ['Shop', 'Gifts', 'Coffee club', 'Brewing guide', 'About', 'Contact'] };

function need(block: Block, width: number): { lines: number; overflow: boolean } {
  const fn = needOf(block);
  if (!fn) throw new Error(`${block.id} has no need`);
  return fn(16, width, 24, undefined);
}

const codes = (input: Page, layout = constructAlone(input)): string[] => [...new Set(verify(input, layout).violations.map((v) => v.code))].sort();

describe('menu bar arrangements in the verifier', () => {
  it('counts a line and the divider, two lines and the divider when centred', () => {
    for (const arrangement of ['split', 'middle', 'button', 'compact']) expect(need({ ...menu, arrangement } as Block, 1440).lines).toBe(2);
    expect(need({ ...menu, arrangement: 'centred' } as Block, 1440).lines).toBe(3);
  });

  it('collapses a centred bar to one line on a phone, where the links do not fit one line', () => {
    expect(need({ ...menu, arrangement: 'centred' } as Block, 390)).toEqual({ lines: 2, overflow: false });
  });

  it('reports an overflow when even the brand and the menu button do not fit', () => {
    expect(need({ ...menu, arrangement: 'split' } as Block, 120).overflow).toBe(true);
  });

  it('passes each arrangement at its exact need', () => {
    for (const arrangement of ['split', 'middle', 'centred', 'button', 'compact']) expect(codes(page([{ ...menu, arrangement } as Block]))).toEqual([]);
  });

  it('reports a bar laid out as split but drawn centred', () => {
    const split = page([{ ...menu, arrangement: 'split' } as Block]);
    const centred = page([{ ...menu, arrangement: 'centred' } as Block]);
    expect(codes(centred, constructAlone(split))).not.toEqual([]);
  });

  it('widens the brand by its logo, so a split bar collapses at a wider width', () => {
    const split = { ...menu, arrangement: 'split' } as Menu;
    const lastKept = (block: Menu): number => {
      let width = 2560;
      while (menuKeepsArrangement(block, DEFAULT_PAGE_FONTS.body, 16, width)) width -= 1;
      return width;
    };
    expect(lastKept({ ...split, logo: 12 })).toBeGreaterThan(lastKept(split));
  });

  it('passes a wide logo at its exact need, and reports chips laid out without the logo', () => {
    for (const arrangement of [undefined, 'split', 'centred']) expect(codes(page([{ ...menu, arrangement, logo: 12 } as Block]))).toEqual([]);
    expect(codes(page([{ ...menu, logo: 12 } as Block]), constructAlone(page([menu])))).not.toEqual([]);
  });

  it('reports a logo outside 3 to 12', () => {
    for (const logo of [2, 13, 4.5]) expect(codes(page([{ ...menu, logo } as Block])).filter((c) => c.startsWith('input.'))).not.toEqual([]);
  });

  it('reports an unknown arrangement', () => {
    const input = codes(page([{ ...menu, arrangement: 'mega' } as unknown as Block])).filter((c) => c.startsWith('input.'));
    expect(input).not.toEqual([]);
  });
});
