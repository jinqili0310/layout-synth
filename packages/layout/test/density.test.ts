/** Spacing density (SPEC 3.5): one step down or up the spacing scale for margins, gutters and gaps. */
import { describe, expect, it } from 'vitest';
import presets from '../../../docs/layout/data/presets.json';
import { DENSITIES, PRESET_KEYS, createSolver, presetFor, serializeLayout, solve, spacingFloor, validatePage, type Block, type Density, type Heuristic, type LayoutPage } from '../src/index';

const BLOCKS: Block[] = [
  { id: 'h', kind: 'heading', level: 1, text: 'Grids that keep their promises' },
  { id: 'a', kind: 'text', text: 'Margins, gutters and gaps all come from one spacing scale, so a page keeps its rhythm.' },
  { id: 'i', kind: 'image', src: 'a.jpg', aspect: [4, 3] },
  { id: 's', kind: 'heading', level: 2, text: 'Next section' },
  { id: 'b', kind: 'text', text: 'A section gap comes before every heading after the first row.' },
];

const heuristicOf = (key: string): Heuristic => (key === 'golden' ? { kind: 'golden' } : { kind: 'modular', ratio: key as Exclude<Heuristic, { kind: 'golden' }>['ratio'] });

function page(density?: Density, heuristic: Heuristic = { kind: 'golden' }): LayoutPage {
  return { format: 'layout-page/1', heuristic, ...(density === undefined ? {} : { density }), blocks: BLOCKS };
}

describe('density', () => {
  it('normal is exactly the page without a density', () => {
    expect(serializeLayout(solve(page('normal')))).toBe(serializeLayout(solve(page())));
  });

  it('moves margin, gutter and gaps one scale step, keeping the 8-column margin and gutter and the inset floors', () => {
    for (const key of PRESET_KEYS) {
      const scale: number[] = presets.presets[key as keyof typeof presets.presets].spacingScale;
      const normal = presetFor(heuristicOf(key)).tiers;
      for (const [density, step] of [['tight', -1], ['roomy', 1]] as const) {
        presetFor(heuristicOf(key), density).tiers.forEach((tier, i) => {
          const base = normal[i];
          if (!base) throw new Error(`no tier ${i}`);
          for (const field of ['margin', 'gutter', 'rowGap', 'sectionGap'] as const) {
            const pinned = tier.columns === 8 && (field === 'margin' || field === 'gutter');
            const stepped = scale[scale.indexOf(base[field]) + (pinned ? 0 : step)] ?? -1;
            expect(tier[field], `${key} ${density} ${tier.columns} ${field}`).toBe(Math.max(stepped, spacingFloor(field, tier.columns, scale)));
          }
          expect({ ...tier, margin: 0, gutter: 0, rowGap: 0, sectionGap: 0 }).toEqual({ ...base, margin: 0, gutter: 0, rowGap: 0, sectionGap: 0 });
        });
      }
    }
  });

  it('is what the layout frames record at every density', () => {
    for (const density of DENSITIES) {
      const tiers = presetFor({ kind: 'golden' }, density).tiers;
      for (const { frame } of solve(page(density)).frames) {
        const tier = tiers.find((t) => t.columns === frame.columns);
        expect(frame).toMatchObject({ margin: tier?.margin, gutter: tier?.gutter, rowGap: tier?.rowGap, sectionGap: tier?.sectionGap });
      }
    }
  });

  it('is kept by edits, which equal a full solve and undo to the identical layout', () => {
    for (const density of ['tight', 'roomy'] as const) {
      const solver = createSolver(page(density, { kind: 'modular', ratio: 'perfect-fourth' }));
      const original = serializeLayout(solver.layout());
      const result = solver.insert(2, { id: 'x', kind: 'text', text: 'Added beside.', beside: true, span: 4 });
      expect(solver.page.density).toBe(density);
      expect(serializeLayout(result.layout)).toBe(serializeLayout(solve(solver.page)));
      expect(serializeLayout(solver.delete(2).layout)).toBe(original);
    }
  });

  it('rejects an unknown density', () => {
    expect(validatePage({ ...page(), density: 'cosy' }).map((issue) => issue.rule)).toEqual(['page.density']);
  });
});
