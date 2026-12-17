/** Spacing as small blocks: per-role steps, presets, the rules a step must keep, relations and the page's gaps. */
import { solve, type Block } from '@layout-synth/layout';
import { fuzzPage } from '@layout-synth/layout/fuzz';
import { describe, expect, it } from 'vitest';
import type { EditorDoc } from '../src/model/doc';
import { setDensity, setHeuristic } from '../src/model/edits';
import { columnGutters, pageGaps, resized } from '../src/model/gaps';
import { placeLayout } from '../src/model/geometry';
import { derivePage } from '../src/model/page';
import { floorReason, presetOf, relation, relationLabel, stepOptions, stepRole, stepsOf, tierOf, withPreset, withSteps } from '../src/model/spacing';
import { readDoc } from '../src/model/storage';
import { nearestOption } from '../src/ui/useGapDrag';

const golden = { kind: 'golden' } as const;
const zero = { margin: 0, gutter: 0, rowGap: 0, sectionGap: 0 };
const doc = (extra: Partial<EditorDoc> = {}): EditorDoc => ({ id: 'p', title: 'Page', heuristic: golden, blocks: [], ...extra });

describe('steps and presets', () => {
  it('store a preset as a density and anything else as per-role offsets only', () => {
    expect(withSteps(doc(), { margin: -1, gutter: -1, rowGap: -1, sectionGap: -1 })).toEqual(doc({ density: 'tight' }));
    expect(withSteps(doc({ density: 'roomy' }), zero)).toEqual(doc());
    const custom = withSteps(doc({ density: 'tight' }), { ...zero, rowGap: 1 });
    expect(custom).toEqual(doc({ spacing: { rowGap: 1 } }));
    expect(presetOf(stepsOf(custom))).toBe('custom');
    expect(withPreset(custom, 'roomy')).toEqual(doc({ density: 'roomy' }));
    expect(setDensity(custom, 'normal')).toEqual(doc());
  });

  it('pass the steps to the page the solver gets', () => {
    expect(derivePage(doc({ spacing: { gutter: -1 } })).page.spacing).toEqual({ gutter: -1 });
    expect(derivePage(doc()).page).not.toHaveProperty('spacing');
  });

  it('drop custom steps a new proportion cannot take, and read only legal ones from storage', () => {
    const tall = doc({ spacing: { rowGap: 2 } });
    expect(stepRole(golden, stepsOf(tall), 'rowGap', 0).ok).toBe(true);
    expect(setHeuristic(tall, { kind: 'modular', ratio: 'minor-third' }).spacing).toEqual({ rowGap: 2 });
    expect(readDoc({ ...doc(), spacing: { rowGap: 1, sectionGap: -1 } })?.spacing).toEqual({ rowGap: 1, sectionGap: -1 });
    expect(readDoc({ ...doc(), spacing: { rowGap: 9 } })?.spacing).toBeUndefined();
    expect(readDoc({ ...doc(), spacing: { padding: 1 } })?.spacing).toBeUndefined();
    expect(readDoc({ ...doc(), spacing: { rowGap: 0.5 } })?.spacing).toBeUndefined();
  });
});

describe('stepRole', () => {
  it('moves one role one step on the scale', () => {
    const out = stepRole(golden, zero, 'rowGap', 1);
    expect(out).toEqual({ ok: true, steps: { ...zero, rowGap: 1 } });
    expect(tierOf(golden, { ...zero, rowGap: 1 }, 1440)?.rowGap).toBe(32);
  });

  it('refuses a step that breaks a spacing rule, with its reason', () => {
    expect(stepRole(golden, { ...zero, rowGap: 2 }, 'rowGap', 1)).toEqual({ ok: false, message: "A section gap can't be smaller than the row gap" });
    expect(stepRole(golden, zero, 'margin', 2)).toMatchObject({ ok: false, message: expect.stringMatching(/narrower than 272 px at 320 px/) });
    const bottom = stepRole(golden, { ...zero, gutter: -1 }, 'gutter', -1);
    expect(bottom.ok).toBe(false);
  });
});

describe('stepOptions', () => {
  it('offer every value of the scale, increasing, with the current one allowed and refused ones explained', () => {
    const options = stepOptions(golden, zero, 'rowGap', 1440);
    const values = options.map((o) => o.value);
    expect(values).toEqual([...values].sort((a, b) => a - b));
    expect(new Set(values).size).toBe(values.length);
    expect(options.find((o) => o.step === 0)).toMatchObject({ value: 24, reason: undefined });
    expect(options.find((o) => o.value > 56)?.reason).toBe("A section gap can't be smaller than the row gap");
  });

  it('snap a dragged size to the nearest step', () => {
    const options = stepOptions(golden, zero, 'rowGap', 1440);
    expect(options.map((o) => o.value)).toEqual([8, 16, 24, 32, 56, 88, 144]);
    expect(nearestOption(options, 29)?.value).toBe(32);
    expect(nearestOption(options, 27)?.value).toBe(24);
    expect(nearestOption(options, 28)?.value).toBe(24);
    expect(nearestOption(options, 5000)?.value).toBe(options[options.length - 1]?.value);
  });
});

describe('relations', () => {
  it('name equal sizes and small fractions, and approximate the rest', () => {
    expect(relation(24, 24)).toBe('=');
    expect(relation(24, 48)).toBe('½');
    expect(relation(48, 24)).toBe('2×');
    expect(relation(16, 24)).toBe('⅔');
    expect(relation(56, 24)).toBe('≈ 2.3×');
  });

  it('label a role from the real tier', () => {
    const tier = tierOf(golden, zero, 1440);
    expect(tier && relationLabel(golden, tier, 'rowGap')).toBe('Row gap 24 px · step 3 · ≈ 0.4× margin · ¾ gutter · ≈ 0.4× section gap');
  });
});

describe('pageGaps', () => {
  const page = fuzzPage(7, 2, 40);
  const blocks = new Map<string, Block>(page.blocks.map((b) => [b.id, b]));
  const placement = placeLayout(solve(page), blocks, page, 1440);

  it('cover both margins, the gap above every row after the first, the gutter between boxes side by side, and the free parts of the column gutters', () => {
    const gaps = pageGaps(placement);
    const { tier } = placement.frame;
    expect(gaps.filter((g) => g.role === 'margin')).toHaveLength(2);
    expect(gaps.filter((g) => g.role === 'rowGap' || g.role === 'sectionGap')).toHaveLength(placement.rows - 1);
    for (const g of gaps.filter((x) => x.axis === 'y')) expect(g.height).toBe(g.role === 'rowGap' ? tier.rowGap : tier.sectionGap);
    const beside = gaps.filter((g) => g.role === 'gutter');
    const sideBySide = placement.bands.filter((band) => placement.boxes.filter((b) => b.y === band.y).length > 1).length;
    expect(beside.length).toBeGreaterThanOrEqual(sideBySide);
    const columns = columnGutters(placement);
    const edges = new Set(placement.frame.right.slice(0, -1));
    expect(new Set(columns.map((g) => g.x)).size).toBeGreaterThan(0);
    for (const g of columns) {
      expect(g.width).toBe(tier.gutter);
      expect(edges.has(g.x)).toBe(true);
    }
  });

  it('resize from the start edge (the right margin from its outer edge)', () => {
    const right = pageGaps(placement).find((g) => g.key === 'margin-right');
    const grown = right && resized(right, right.width + 10);
    expect(grown && grown.x + grown.width).toBe(right && right.x + right.width);
  });
});

describe('inset floors (SPEC 3.8)', () => {
  it('name the floor where a smaller step stops, and stay quiet where the step is honoured', () => {
    expect(tierOf(golden, { ...zero, margin: -1 }, 390)?.margin).toBe(16);
    expect(floorReason(golden, { ...zero, margin: -1 }, 'margin', 390)).toBe('Kept at 16 px here so content stays at least 16 px from its edge');
    expect(floorReason(golden, zero, 'margin', 390)).toBeUndefined();
    expect(floorReason(golden, { ...zero, margin: -1 }, 'margin', 1440)).toBeUndefined();
    expect(floorReason(golden, { ...zero, sectionGap: -1 }, 'sectionGap', 1440)).toMatch(/^Kept at 56 px here so content stays at least 24 px/);
  });
});
