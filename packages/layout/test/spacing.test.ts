/** Per-role spacing offsets (SPEC 2.1, 3.5): steps along the spacing scale on top of the density, and the spacing rules. */
import { verify } from '@layout-synth/layout-verify';
import { describe, expect, it } from 'vitest';
import {
  DENSITIES, PRESET_KEYS, SPACING_ROLES, createSolver, presetFor, serializeLayout, solve, spacingProblems, spacingSteps, validatePage,
  type Block, type Density, type Heuristic, type LayoutPage, type SpacingOffsets,
} from '../src/index';
import { randomSpacing, seededRandom } from '../scripts/fuzz/pages';

const BLOCKS: Block[] = [
  { id: 'h', kind: 'heading', level: 1, text: 'Grids that keep their promises' },
  { id: 'a', kind: 'text', text: 'Margins, gutters and gaps all come from one spacing scale, so a page keeps its rhythm.' },
  { id: 'i', kind: 'image', src: 'a.jpg', aspect: [4, 3] },
  { id: 'q', kind: 'quote', text: 'Every role can move on its own.', cite: 'The spec' },
  { id: 's', kind: 'heading', level: 2, text: 'Next section' },
  { id: 'b', kind: 'text', text: 'A section gap comes before every heading after the first row.', beside: true, span: 4 },
];

const heuristicOf = (key: string): Heuristic => (key === 'golden' ? { kind: 'golden' } : { kind: 'modular', ratio: key as Exclude<Heuristic, { kind: 'golden' }>['ratio'] });
const golden: Heuristic = { kind: 'golden' };

function page(spacing?: SpacingOffsets, density?: Density, heuristic: Heuristic = golden): LayoutPage {
  return { format: 'layout-page/1', heuristic, ...(density ? { density } : {}), ...(spacing ? { spacing } : {}), blocks: BLOCKS };
}

const uniform = (step: number): SpacingOffsets => ({ margin: step, gutter: step, rowGap: step, sectionGap: step });

describe('spacing steps', () => {
  it('adds the density step to each role offset', () => {
    expect(SPACING_ROLES).toEqual(['margin', 'gutter', 'rowGap', 'sectionGap']);
    expect(spacingSteps(undefined, undefined)).toEqual(uniform(0));
    expect(spacingSteps('tight', { gutter: 2 })).toEqual({ margin: -1, gutter: 1, rowGap: -1, sectionGap: -1 });
    expect(spacingSteps('roomy', { margin: -1, sectionGap: 3 })).toEqual({ margin: 0, gutter: 1, rowGap: 1, sectionGap: 4 });
  });

  it('equals the density tables when all four offsets are one step, and the normal preset when they cancel', () => {
    for (const key of PRESET_KEYS) {
      const h = heuristicOf(key);
      expect(presetFor(h, 'normal', uniform(-1)).tiers).toEqual(presetFor(h, 'tight').tiers);
      expect(presetFor(h, undefined, uniform(1)).tiers).toEqual(presetFor(h, 'roomy').tiers);
      expect(presetFor(h, 'roomy', uniform(-1))).toBe(presetFor(h));
      expect(presetFor(h, 'tight', {})).toBe(presetFor(h, 'tight'));
      expect(presetFor(h).spacingScale.length).toBeGreaterThan(4);
    }
  });

  it('moves each role alone, the 8-column margin and gutter pinned', () => {
    const normal = presetFor(golden).tiers;
    const moved = presetFor(golden, undefined, { margin: 1, rowGap: -1 }).tiers;
    expect(moved.map((t) => [t.margin, t.gutter, t.rowGap, t.sectionGap])).toEqual(
      normal.map((t) => [t.columns === 8 ? t.margin : nextOnScale(t.margin, 1), t.gutter, nextOnScale(t.rowGap, -1), t.sectionGap]),
    );
  });

  it('gives frames at the page spacing that the verifier passes at every width', () => {
    for (const key of PRESET_KEYS) {
      const h = heuristicOf(key);
      for (const spacing of [{ margin: -1 }, { gutter: 1, sectionGap: 1 }, { rowGap: -1, sectionGap: 2 }, { margin: 1, gutter: -1 }]) {
        const p = page(spacing, undefined, h);
        if (spacingProblems(h, undefined, spacing).length > 0) continue;
        const layout = solve(p);
        const tiers = presetFor(h, undefined, spacing).tiers;
        for (const { frame } of layout.frames) {
          const tier = tiers.find((t) => t.columns === frame.columns);
          expect(frame).toMatchObject({ margin: tier?.margin, gutter: tier?.gutter, rowGap: tier?.rowGap, sectionGap: tier?.sectionGap });
        }
        const report = verify(p, layout);
        expect(report.violations, `${key} ${JSON.stringify(spacing)}`).toEqual([]);
      }
    }
  });

  it('is byte-identical to the density when all four offsets equal its step, and to no spacing when empty', () => {
    expect(serializeLayout(solve(page(uniform(-1))))).toBe(serializeLayout(solve(page(undefined, 'tight'))));
    expect(serializeLayout(solve(page({}, 'roomy')))).toBe(serializeLayout(solve(page(undefined, 'roomy'))));
  });

  it('is kept by edits, which equal a full solve and undo to the identical layout', () => {
    const solver = createSolver(page({ gutter: 1, rowGap: -1 }, 'tight', heuristicOf('minor-third')));
    const original = serializeLayout(solver.layout());
    const result = solver.insert(2, { id: 'x', kind: 'text', text: 'Added beside.', beside: true, span: 4 });
    expect(solver.page.spacing).toEqual({ gutter: 1, rowGap: -1 });
    expect(serializeLayout(result.layout)).toBe(serializeLayout(solve(solver.page)));
    expect(serializeLayout(solver.delete(2).layout)).toBe(original);
  });
});

function nextOnScale(value: number, step: number): number {
  const scale = presetFor(golden).spacingScale;
  return scale[scale.indexOf(value) + step] ?? -1;
}

describe('spacing rules', () => {
  it('holds for every preset at every density', () => {
    for (const key of PRESET_KEYS) for (const d of DENSITIES) expect(spacingProblems(heuristicOf(key), d, undefined), `${key} ${d}`).toEqual([]);
  });

  it.each<[string, SpacingOffsets, Density | undefined, string, string[]]>([
    ['scale low', { margin: -2 }, undefined, 'golden', ['spacing.scale margin No smaller step on the spacing scale']],
    ['scale high', { rowGap: 4 }, 'roomy', 'perfect-fifth', ['spacing.scale rowGap No larger step on the spacing scale']],
    ['full', { margin: 2 }, undefined, 'golden', [
      'spacing.full margin Would make the page narrower than 272 px at 320 px',
      'spacing.full margin Would make the page narrower than 848 px at 1024 px',
    ]],
    ['text low', { margin: 3 }, undefined, 'augmented-fourth', [
      'spacing.full margin Would make the page narrower than 272 px at 320 px',
      'spacing.text - Would make the text column narrower than 228 px at 320 px',
      'spacing.full margin Would make the page narrower than 848 px at 1024 px',
    ]],
    ['text high', { gutter: -1, margin: 0 }, 'tight', 'perfect-fifth', [
      'spacing.scale gutter No smaller step on the spacing scale',
      'spacing.text - Would make the text column wider than 712 px at 2560 px',
    ]],
    ['columns', { gutter: 2 }, undefined, 'golden', ['spacing.columns - Would leave columns narrower than 8 px at 1024 px']],
    ['order', { rowGap: 1, sectionGap: -2 }, undefined, 'golden', ["spacing.order - A section gap can't be smaller than the row gap"]],
  ])('reports %s in plain language', (_name, spacing, density, key, expected) => {
    const found = spacingProblems(heuristicOf(key), density, spacing).map((p) => `${p.rule} ${p.role ?? '-'} ${p.message}`);
    expect(found).toEqual(expected);
    const issues = validatePage(page(spacing, density, heuristicOf(key)));
    expect(issues.map((i) => i.message)).toEqual(spacingProblems(heuristicOf(key), density, spacing).map((p) => p.message));
    expect(() => solve(page(spacing, density, heuristicOf(key)))).toThrow();
  });

  it('rejects a malformed spacing', () => {
    for (const spacing of [{ padding: 1 }, { margin: 0.5 }, { gutter: 9 }, { rowGap: '1' }, 1, null]) {
      expect(validatePage({ ...page(), spacing }).map((issue) => issue.rule), JSON.stringify(spacing)).toEqual(['page.spacing']);
    }
  });

  it('draws only legal fuzz spacings, reproducibly', () => {
    for (const key of PRESET_KEYS) {
      const draw = (seed: number) => {
        const next = seededRandom(seed);
        return Array.from({ length: 20 }, () => randomSpacing(next, heuristicOf(key), 'tight'));
      };
      expect(draw(7)).toEqual(draw(7));
      for (const spacing of draw(7)) expect(spacingProblems(heuristicOf(key), 'tight', spacing)).toEqual([]);
    }
  });
});
