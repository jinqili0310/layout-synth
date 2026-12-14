/** Spacing density (SPEC 2.1, 3.5): the frame is checked against the tier at the page's density (SPEC 6.3). */
import { describe, expect, it } from 'vitest';
import { DENSITIES, type Density } from '../src/data';
import { verify } from '../src/verify';
import type { Frame, Layout, Page } from '../src/types';
import { constructAlone } from './construct';
import { frameAt, loadBase } from './helpers';

function pageAt(density: Density | undefined): Page {
  const { page } = loadBase();
  return density === undefined ? page : { ...page, density };
}

function perturbed(density: Density, tier: number, field: keyof Frame): Layout {
  const layout = constructAlone(pageAt(density));
  frameAt(layout, tier).frame[field] += 8;
  return layout;
}

const firstWidth = [320, 560, 1024];
const FAILURES: [Density, string, number, keyof Frame][] = DENSITIES.flatMap((d): [Density, string, number, keyof Frame][] => [
  [d, 'a wrong 12-column gutter', 2, 'gutter'],
  [d, 'a wrong 8-column row gap', 1, 'rowGap'],
  [d, 'a wrong 4-column section gap', 0, 'sectionGap'],
]);

describe('density in the verifier', () => {
  it.each(DENSITIES)('passes the all-alone layout of a %s page', (density) => {
    const page = pageAt(density);
    expect(verify(page, constructAlone(page)).violations).toEqual([]);
  });

  it('reads an absent density as normal', () => {
    expect(verify(pageAt(undefined), constructAlone(pageAt('normal'))).ok).toBe(true);
    expect(verify(pageAt('normal'), constructAlone(pageAt(undefined))).ok).toBe(true);
  });

  it.each(FAILURES)('reports only frame for a %s layout with %s', (density, _name, tier, field) => {
    const report = verify(pageAt(density), perturbed(density, tier, field));
    expect(Object.keys(report.counts)).toEqual(['frame']);
    const first = report.violations[0];
    expect([first?.from, first?.details]).toEqual([firstWidth[tier], expect.stringContaining(field)]);
  });

  it.each<[Density, Density]>([
    ['normal', 'tight'],
    ['tight', 'normal'],
    ['roomy', 'normal'],
    ['tight', 'roomy'],
  ])('reports frame at every width for a %s layout checked against a %s page', (built, read) => {
    const report = verify(pageAt(read), constructAlone(pageAt(built)));
    expect(Object.keys(report.counts)).toEqual(['frame']);
    expect(report.violations.map((v) => [v.from, v.to])).toEqual([[320, 2560]]);
  });

  it('accepts only tight, normal and roomy', () => {
    const layout = constructAlone(pageAt('normal'));
    for (const density of ['loose', 'Tight', 1, null]) {
      expect(Object.keys(verify({ ...pageAt(undefined), density }, layout).counts)).toEqual(['input.schema']);
    }
  });
});
