/**
 * The footer's arrangements (SPEC 2.5 "Footer arrangements"): columns, centred and one row, with a brand mark, a
 * tagline, contact lines and social icons. Needs are counted by hand from the parts table, and every arrangement
 * verifies over the whole width range.
 */
import { verify } from '@layout-synth/layout-verify';
import { describe, expect, it } from 'vitest';
import { compositeNeed, compositeParts, firstBaseline, solve, validatePage, type Block, type LayoutPage } from '../src/index';

const L = 24;
const GRID = { columns: 12, gutter: 24 };
type Footer = Extract<Block, { kind: 'footer' }>;

const full: Footer = {
  id: 'f', kind: 'footer', brand: 'Fernwood', mark: true, tagline: 'Small batch coffee.', text: 'Open daily.',
  contact: ['14 Mill Lane', '555 0100'], linksTitle: 'Shop', links: ['Beans', 'Cups'], help: ['FAQ'], social: ['instagram', 'x', 'email'],
};

const need = (block: Footer, width: number, grid = GRID): number => compositeNeed(compositeParts(block), 16, L, width, grid);
const page = (blocks: Block[]): LayoutPage => ({ format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks });

describe('footer arrangements', () => {
  // C1: brand, tagline, text, two contact lines, space(1), one row of icons = 7; C2: title and two links = 3.
  it('stacks the brand column with its icons under a line of space in columns', () => {
    expect(need(full, 1000)).toBe((2 + 7 + 2) * L);
    expect(need({ ...full, social: [] }, 1000)).toBe((2 + 5 + 2) * L);
  });

  // pad 2, mark 2, brand, tagline, text, 2 contact, space(1) + links row, space(1) + icons, pad 2.
  it('puts the mark above the brand and the links on one row when centred', () => {
    expect(need({ ...full, arrangement: 'centred' }, 1000)).toBe((2 + 2 + 1 + 1 + 1 + 2 + 2 + 2 + 2) * L);
    expect(need({ ...full, arrangement: 'centred', mark: undefined }, 1000)).toBe((2 + 1 + 1 + 1 + 2 + 2 + 2 + 2) * L);
  });

  it('draws one row of brand, links and icons, with the note under a rule', () => {
    expect(need({ ...full, arrangement: 'row' }, 1000)).toBe(5 * L);
    expect(need({ ...full, arrangement: 'row', note: '© 2026 Fernwood' }, 1000)).toBe(7 * L);
  });

  // Measure (200 - 1) / 16 = 12.4 em; k icons take 2.5k - 1 em, so five fit on a line and eight take two.
  it('wraps the icons by the chips rule', () => {
    const icons: Footer = { id: 'f', kind: 'footer', text: 'Hi.', links: [], arrangement: 'row', social: ['instagram', 'facebook', 'tiktok', 'x', 'youtube', 'pinterest', 'linkedin', 'email'] };
    expect(need(icons, 200)).toBe((2 + 2 + 2) * L);
    expect(need(icons, 1000)).toBe((2 + 1 + 2) * L);
  });

  it('has its first baseline under the top padding, and under the mark when centred', () => {
    expect(firstBaseline(compositeParts(full))).toBe(4);
    expect(firstBaseline(compositeParts({ ...full, arrangement: 'row' }))).toBe(4);
    expect(firstBaseline(compositeParts({ ...full, arrangement: 'centred' }))).toBe(8);
  });

  it('rejects an unknown or repeated social entry, a false mark and an unknown arrangement', () => {
    const rules = (extra: Record<string, unknown>) => validatePage(page([{ ...full, ...extra } as Block])).map((i) => i.rule);
    expect(rules({})).toEqual([]);
    expect(rules({ social: ['instagram', 'instagram'] })).toEqual(['composite.repeat']);
    expect(rules({ social: ['myspace'] })).toEqual(['composite.enum']);
    expect(rules({ mark: false })).toEqual(['composite.enum']);
    expect(rules({ arrangement: 'grid' })).toEqual(['composite.enum']);
  });

  it.each(['columns', 'centred', 'row'] as const)('verifies a page with a %s footer from 320 to 2560 px', (arrangement) => {
    const input = page([
      { id: 'h', kind: 'heading', level: 1, text: 'Fernwood Coffee' },
      { id: 't', kind: 'text', text: 'Small batch coffee, roasted by hand every week.' },
      { ...full, arrangement, note: '© 2026 Fernwood Coffee', social: ['instagram', 'facebook', 'tiktok', 'x', 'youtube', 'pinterest', 'linkedin', 'email'] },
    ]);
    expect(verify(input, solve(input)).violations).toEqual([]);
  });
});
