/** The grid model: span hints from column counts, snap targets on the solver's own edges and guides. */
import { frameAt, nominalSpans, placeRow, preferredSpan, presetFor, solve, type Block, type WidthFrame } from '@layout-synth/layout';
import { fuzzPage } from '@layout-synth/layout/fuzz';
import { describe, expect, it } from 'vitest';
import { placeLayout } from '../src/model/geometry';
import { gridSummary, guideOf, narrowShare, nearestTarget, resizeTargets, splitTargets, twelfthsFor } from '../src/model/grid';

const golden = (w: number, density: 'tight' | 'normal' | 'roomy' = 'normal'): WidthFrame => frameAt(presetFor({ kind: 'golden' }, density), w);

describe('twelfthsFor', () => {
  it.each([8, 12])('gives a span hint whose preferred column count is c, for every c of %i columns', (n) => {
    for (let c = 1; c <= n; c++) expect(preferredSpan(twelfthsFor(c, n), n)).toBe(c);
  });
});

describe('guides', () => {
  it('lie where the solver places a ratio row (SPEC 3.6)', () => {
    const frame = golden(1440);
    for (const k of [1, -1, 2, -2]) {
      const [a, b] = placeRow(frame, { lane: 'full', split: k as 1, boxes: [{ block: 'a', col: 0, span: 6 }, { block: 'b', col: 6, span: 6 }] });
      const guide = guideOf(frame, 'full', k);
      expect(guide.x0).toBe((a?.x ?? 0) + (a?.width ?? 0));
      expect(guide.x1).toBe(b?.x);
    }
  });
});

describe('resizeTargets', () => {
  const frame = golden(1440);
  const box = { x: frame.left[0] ?? 0, width: 0, col: 0, span: 6 };

  it('on the right are the column edges the box can reach, plus the lane guides when it starts the lane', () => {
    const targets = resizeTargets(frame, 'full', box, 'right', 'golden');
    const columns = targets.filter((t) => t.kind === 'column');
    expect(columns.map((t) => t.x)).toEqual(Array.from(frame.right));
    expect(columns.map((t) => t.columns)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const guides = targets.filter((t) => t.kind === 'guide');
    expect(guides).toHaveLength(4);
    guides.forEach((g, i) => {
      const k = [1, -1, 2, -2][i] ?? 1;
      expect(g.x).toBe(guideOf(frame, 'full', k).x0);
      expect(preferredSpan(g.twelfths, 12)).toBe(nominalSpans(12, k, frame.preset.ratioPowers)[0]);
    });
  });

  it('on the left of a box that ends the lane are the left column edges and the guides of the second box', () => {
    const targets = resizeTargets(frame, 'full', { ...box, col: 6 }, 'left', 'golden');
    expect(targets.filter((t) => t.kind === 'column').map((t) => t.columns)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(targets.filter((t) => t.kind === 'guide').map((t) => t.x)).toEqual([1, -1, 2, -2].map((k) => guideOf(frame, 'full', k).x1));
  });

  it('are none at 4 columns, where width hints do not count', () => {
    expect(resizeTargets(golden(390), 'full', box, 'right', 'golden')).toEqual([]);
  });

  it('snap to the nearest, the column edge on a tie', () => {
    const targets = resizeTargets(frame, 'full', box, 'right', 'golden');
    const edge = frame.right[3] ?? 0;
    expect(nearestTarget(targets, edge + 3)?.x).toBe(edge);
    expect(nearestTarget([{ x: 10, id: 'a' }, { x: 20, id: 'b' }], 15)?.id).toBe('a');
  });
});

describe('splitTargets', () => {
  it('split the lane at each inner column edge into column counts that add up, and at each guide', () => {
    const frame = golden(1440);
    const targets = splitTargets(frame, 'full', 'golden');
    const columns = targets.filter((t) => t.kind === 'column');
    expect(columns).toHaveLength(11);
    columns.forEach((t, i) => {
      expect(t.x).toBe(frame.right[i]);
      expect(preferredSpan(t.first, 12) + preferredSpan(t.second, 12)).toBe(12);
    });
    expect(targets.filter((t) => t.kind === 'guide')).toHaveLength(4);
  });
});

describe('the proportion cards and the summary', () => {
  it('draw the narrow share 1 / (1 + r)', () => {
    expect(narrowShare('golden')).toBeCloseTo(0.382, 3);
    expect(narrowShare('minor-third')).toBeCloseTo(1 / 2.2, 3);
  });

  it('summarise the frame at the page density', () => {
    expect(gridSummary(golden(1440))).toMatch(/^12 columns · 32 px gutters · \d+ px margins · 24 px between rows · 56 px before a heading$/);
    expect(gridSummary(golden(1440, 'tight'))).toMatch(/^12 columns · 24 px gutters · \d+ px margins · 16 px between rows · 56 px before a heading$/);
  });
});

describe('placement bands', () => {
  it('give each row its gap from the frame at the density, and its boxes their columns', () => {
    const page = { ...fuzzPage(7, 2, 40), density: 'roomy' as const };
    const blocks = new Map<string, Block>(page.blocks.map((b) => [b.id, b]));
    const placement = placeLayout(solve(page), blocks, page, 1440);
    const { tier } = placement.frame;
    expect(placement.bands).toHaveLength(placement.rows);
    placement.bands.forEach((band, i) => {
      expect(band.gap).toBe(i === 0 ? 0 : band.section ? tier.sectionGap : tier.rowGap);
      for (const box of placement.boxes.filter((b) => b.y === band.y)) {
        if (band.split === undefined) expect(box.x).toBe(placement.frame.left[box.col]);
      }
    });
  });
});
