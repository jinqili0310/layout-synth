/** The footer's arrangements in the verifier (SPEC 2.5 "Footer arrangements"): needs, input rules and red cases. */
import { describe, expect, it } from 'vitest';
import { needOf } from '../src/checks/geometry';
import { verify } from '../src/verify';
import type { Block, Page } from '../src/types';
import { constructAlone } from './construct';

const GRID_12 = { columns: 12, gutter: 24 };
const page = (blocks: Block[]): Page => ({ format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks });

const full: Block = {
  id: 'f', kind: 'footer', brand: 'Fernwood', mark: true, tagline: 'Small batch coffee.', text: 'Open daily.',
  contact: ['14 Mill Lane', '555 0100'], linksTitle: 'Shop', links: ['Beans', 'Cups'], help: ['FAQ'], social: ['instagram', 'x', 'email'],
};

function lines(block: Block, width: number, grid: { columns: number; gutter: number } | undefined = GRID_12): number {
  const need = needOf(block);
  if (!need) throw new Error(`${block.id} has no need`);
  return need(16, width, 24, grid).lines;
}

const codes = (input: Page, layout = constructAlone(input)): string[] => [...new Set(verify(input, layout).violations.map((v) => v.code))].sort();

describe('footer arrangements in the verifier', () => {
  it('counts each arrangement from the parts table', () => {
    expect(lines(full, 1000)).toBe(2 + 7 + 2);
    expect(lines({ ...full, arrangement: 'centred' }, 1000)).toBe(2 + 2 + 1 + 1 + 1 + 2 + 2 + 2 + 2);
    expect(lines({ ...full, arrangement: 'row' }, 1000)).toBe(5);
  });

  // Measure (200 - 1) / 16 = 12.4 em: five 1.5 em icons one em apart fit (11.5 em), a sixth does not.
  it('wraps social icons five to a line at 200 px', () => {
    const social = ['instagram', 'facebook', 'tiktok', 'x', 'youtube', 'pinterest'];
    const row: Block = { id: 'f', kind: 'footer', text: 'Hi.', links: [], arrangement: 'row', social };
    expect(lines(row, 200)).toBe(2 + 2 + 2);
    expect(lines({ ...row, social: social.slice(0, 5) }, 200)).toBe(2 + 1 + 2);
  });

  it('passes each arrangement at its exact need', () => {
    for (const arrangement of ['columns', 'centred', 'row'] as const) expect(codes(page([{ ...full, arrangement }]))).toEqual([]);
  });

  it('reports a footer laid out for columns but drawn centred', () => {
    const columns = page([full]);
    const centred = page([{ ...full, arrangement: 'centred' }]);
    expect(codes(centred, constructAlone(columns))).not.toEqual([]);
  });

  it('reports a repeated or unknown social entry and an unknown arrangement', () => {
    const invalid = (extra: Record<string, unknown>) => codes(page([{ ...full, ...extra } as Block])).filter((c) => c.startsWith('input.'));
    expect(invalid({ social: ['x', 'x'] })).not.toEqual([]);
    expect(invalid({ social: ['myspace'] })).not.toEqual([]);
    expect(invalid({ arrangement: 'grid' })).not.toEqual([]);
    expect(invalid({ mark: false })).not.toEqual([]);
  });
});
