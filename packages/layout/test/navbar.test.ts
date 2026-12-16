/**
 * Menu bar arrangements (SPEC 2.5 "Menu bar arrangements"): each arrangement's height, the collapse to the compact
 * form where it does not fit, where the items go, and that every arrangement verifies from 320 to 2560 px.
 */
import { verify } from '@layout-synth/layout-verify';
import { describe, expect, it } from 'vitest';
import { barForm, barPlace, compositeNeed, compositeParts, firstBaseline, solve, validatePage, type BarPart, type Block, type LayoutPage } from '../src/index';
import { UNITS_PER_EM as U } from '../src/data';

const L = 24;
type Menu = Extract<Block, { kind: 'menu' }>;
const ARRANGEMENTS = ['split', 'middle', 'centred', 'button', 'compact'] as const;

const menu: Menu = { id: 'm', kind: 'menu', brand: 'Fernwood Coffee', links: ['Shop', 'Gifts', 'Coffee club', 'Brewing guide', 'About', 'Contact'] };
const page = (blocks: Block[]): LayoutPage => ({ format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks });
const need = (block: Menu, width: number): number => compositeNeed(compositeParts(block), 16, L, width);
const barOf = (block: Menu): BarPart => {
  const part = compositeParts(block)[0];
  if (part?.kind !== 'bar') throw new Error('no bar part');
  return part;
};

describe('menu bar arrangements', () => {
  it('keeps the wrapping chips when a menu has no arrangement', () => {
    expect(compositeParts(menu).map((p) => p.kind)).toEqual(['chips', 'space']);
    expect(need(menu, 300)).toBeGreaterThan(2 * L);
  });

  it('is one line and a divider wide, two lines and a divider when centred', () => {
    for (const arrangement of ['split', 'middle', 'button', 'compact'] as const) expect(need({ ...menu, arrangement }, 1440)).toBe(2 * L);
    expect(need({ ...menu, arrangement: 'centred' }, 1440)).toBe(3 * L);
  });

  it('collapses to the compact form at the first width where the arrangement does not fit', () => {
    for (const arrangement of ARRANGEMENTS.filter((a) => a !== 'compact')) {
      const part = barOf({ ...menu, arrangement });
      expect(barForm(part, 16, 1440)).toBe(arrangement);
      let width = 2560;
      while (barForm(part, 16, width - 1) === arrangement) width -= 1;
      expect(barForm(part, 16, width - 1)).toBe('compact');
      for (const narrower of [width - 1, 320]) expect(barForm(part, 16, narrower)).toBe('compact');
    }
    expect(need({ ...menu, arrangement: 'centred' }, 320)).toBe(2 * L);
  });

  // Measure (W - 1) * U / 16: split needs b + 2U + the links' run, so it fits at exactly that.
  it('fits split exactly at its measure', () => {
    const part = barOf({ ...menu, arrangement: 'split' });
    const run = [...part.links].reduce((sum, w) => sum + w, 0) + (part.links.length - 1) * U;
    const exact = Math.ceil(((part.brand + 2 * U + run) * 16) / U) + 1;
    expect(barForm(part, 16, exact)).toBe('split');
    expect(barForm(part, 16, exact - 1)).toBe('compact');
  });

  it('draws no menu button without links, and overflows only when the brand does not fit', () => {
    const bare: Menu = { ...menu, links: [], arrangement: 'split' };
    expect(barPlace(barOf(bare), 16, 1000).items.map((i) => i.index)).toEqual([0]);
    expect(need(bare, 40)).toBe(-1);
  });

  it('places every item inside the box, an em clear of its neighbours, at every width', () => {
    for (const arrangement of ARRANGEMENTS) {
      const part = barOf({ ...menu, arrangement });
      for (let width = 320; width <= 2560; width += 7) {
        const { items } = barPlace(part, 16, width);
        for (const item of items) expect(item.left >= 0 && item.left + item.width <= width - 1 + 1e-9).toBe(true);
        for (const line of [0, 1]) {
          const row = items.filter((i) => i.line === line).sort((a, b) => a.left - b.left);
          row.slice(1).forEach((item, k) => expect(item.left - ((row[k]?.left ?? 0) + (row[k]?.width ?? 0))).toBeGreaterThanOrEqual(16 - 1));
        }
      }
    }
  });

  it('starts its text on the first line', () => {
    for (const arrangement of ARRANGEMENTS) expect(firstBaseline(compositeParts({ ...menu, arrangement }))).toBe(0);
  });

  it('rejects an unknown arrangement', () => {
    const rules = (extra: Record<string, unknown>) => validatePage(page([{ ...menu, ...extra } as Block])).map((i) => i.rule);
    expect(rules({ arrangement: 'split' })).toEqual([]);
    expect(rules({ arrangement: 'mega' })).toEqual(['composite.enum']);
  });

  it('widens the brand by a logo m by (m + 1) U / 2, in the chips and the bar, and collapses earlier', () => {
    const chipsOf = (block: Menu): number => {
      const part = compositeParts(block)[0];
      return part?.kind === 'chips' ? (part.units[0] ?? 0) : -1;
    };
    expect(chipsOf({ ...menu, logo: 5 }) - chipsOf(menu)).toBe(3 * U);
    expect(barOf({ ...menu, arrangement: 'split', logo: 3 }).brand - barOf({ ...menu, arrangement: 'split' }).brand).toBe(2 * U);
    const firstCompact = (block: Menu): number => {
      let width = 2560;
      while (barForm(barOf(block), 16, width) !== 'compact') width -= 1;
      return width;
    };
    expect(firstCompact({ ...menu, arrangement: 'split', logo: 12 })).toBeGreaterThan(firstCompact({ ...menu, arrangement: 'split' }));
  });

  it('rejects a logo outside 3 to 12 or not an integer', () => {
    const rules = (logo: unknown) => validatePage(page([{ ...menu, logo } as Block])).map((i) => i.rule);
    expect(rules(3)).toEqual([]);
    expect(rules(12)).toEqual([]);
    for (const bad of [2, 13, 4.5, '4']) expect(rules(bad)).toEqual(['composite.range']);
  });

  it.each([undefined, ...ARRANGEMENTS])('verifies a page with a %s menu bar and a wide logo from 320 to 2560 px', (arrangement) => {
    const input = page([{ ...menu, arrangement, logo: 12 }, { id: 't', kind: 'text', text: 'Small batch coffee, roasted by hand every week.' }]);
    expect(verify(input, solve(input)).violations).toEqual([]);
  });

  it.each(ARRANGEMENTS)('verifies a page with a %s menu bar from 320 to 2560 px', (arrangement) => {
    const input = page([
      { ...menu, arrangement },
      { id: 'h', kind: 'heading', level: 1, text: 'Fernwood Coffee' },
      { id: 't', kind: 'text', text: 'Small batch coffee, roasted by hand every week.' },
    ]);
    expect(verify(input, solve(input)).violations).toEqual([]);
  });
});
