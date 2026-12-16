/** Spacing offsets (SPEC 2.1, 3.5): frames are checked at the page's density and spacing, and illegal spacings are input problems. */
import { describe, expect, it } from 'vitest';
import { checkPageLimits } from '../src/checks/input';
import { presetFor, tierAt, type Density, type SpacingOffsets } from '../src/data';
import { verify } from '../src/verify';
import type { Heuristic, Page } from '../src/types';
import { constructAlone } from './construct';
import { frameAt, loadBase } from './helpers';

function pageWith(spacing: unknown, density?: Density, heuristic?: Heuristic): Page {
  const { page } = loadBase();
  // The page is deliberately built from unchecked input: verify() must not trust its shape.
  return { ...page, ...(heuristic ? { heuristic } : {}), ...(density ? { density } : {}), spacing } as Page;
}

const golden = presetFor('golden');

describe('spacing in the verifier', () => {
  it.each<[string, SpacingOffsets, Density | undefined]>([
    ['each role one step up', { margin: 1, gutter: 1, rowGap: 1, sectionGap: 1 }, undefined],
    ['mixed steps', { margin: -1, rowGap: 2, sectionGap: 2 }, undefined],
    ['steps on top of a density', { gutter: 1, sectionGap: 1 }, 'tight'],
    ['an empty object', {}, 'roomy'],
  ])('passes the all-alone layout of a page with %s', (_name, spacing, density) => {
    const page = pageWith(spacing, density);
    expect(verify(page, constructAlone(page)).violations).toEqual([]);
  });

  it('derives the tiers from the normal tables, the 8-column margin and gutter pinned', () => {
    expect(tierAt(golden, 1200, 'normal', { margin: 1, gutter: -1 })).toMatchObject({ margin: 88, gutter: 24 });
    expect(tierAt(golden, 700, 'normal', { margin: 1, gutter: -1, rowGap: 2 })).toMatchObject({ margin: 32, gutter: 24, rowGap: 56 });
    const all = { margin: 1, gutter: 1, rowGap: 1, sectionGap: 1 };
    for (const w of [320, 700, 1200]) expect(tierAt(golden, w, 'normal', all)).toEqual(tierAt(golden, w, 'roomy'));
    for (const w of [320, 700, 1200]) expect(tierAt(golden, w, 'roomy', { margin: -1, gutter: -1, rowGap: -1, sectionGap: -1 })).toEqual(tierAt(golden, w));
  });

  it('reports frame where a layout keeps the normal margin of a page with margin +1', () => {
    const report = verify(pageWith({ margin: 1 }), constructAlone(pageWith(undefined)));
    expect(Object.keys(report.counts)).toEqual(['frame']);
    expect(report.violations.map((v) => [v.from, v.to])).toEqual([[320, 559], [1024, 2560]]);
    expect(report.violations[0]?.details).toContain('margin');
  });

  it('reports frame for a row gap off by a step, and for a perturbed frame', () => {
    const report = verify(pageWith({ rowGap: -1 }), constructAlone(pageWith(undefined)));
    expect(Object.keys(report.counts)).toEqual(['frame']);
    expect(report.violations.map((v) => [v.from, v.to, v.details.startsWith('rowGap')])).toEqual([[320, 2560, true]]);
    const page = pageWith({ rowGap: 1, sectionGap: 1 });
    const layout = constructAlone(page);
    frameAt(layout, 1).frame.rowGap += 8;
    expect(verify(page, layout).violations.map((v) => [v.code, v.from, v.to])).toEqual([['frame', 560, 1023]]);
  });

  const modular = (ratio: string): Heuristic => ({ kind: 'modular', ratio }) as Heuristic;
  it.each<[string, SpacingOffsets, Density | undefined, Heuristic | undefined]>([
    ['spacing.scale', { margin: -2 }, undefined, undefined],
    ['spacing.full', { margin: 2 }, undefined, undefined],
    ['spacing.text', { gutter: -1 }, 'tight', modular('perfect-fifth')],
    ['spacing.text', { margin: 3 }, undefined, modular('augmented-fourth')],
    ['spacing.columns', { gutter: 2 }, undefined, undefined],
    ['spacing.order', { rowGap: 3, sectionGap: -3 }, undefined, undefined],
  ])('reports %s for spacing %j as an input limit', (rule, spacing, density, heuristic) => {
    const page = pageWith(spacing, density, heuristic);
    const report = verify(page, constructAlone(pageWith(undefined)));
    expect(Object.keys(report.counts)).toEqual(['input.limit']);
    expect(report.violations.some((v) => v.details.startsWith(`${rule}:`))).toBe(true);
  });

  it.each<[string, unknown]>([
    ['an unknown key', { padding: 1 }],
    ['a non-integer', { margin: 0.5 }],
    ['a step out of range', { gutter: 9 }],
    ['a string', { rowGap: '1' }],
    ['a non-object', 1],
  ])('rejects %s as an input problem', (_name, spacing) => {
    const report = verify(pageWith(spacing), constructAlone(pageWith(undefined)));
    expect(Object.keys(report.counts)).toEqual(['input.schema']);
    expect(checkPageLimits(pageWith(spacing)).map((v) => v.code)).toEqual(['input.limit']);
  });
});
