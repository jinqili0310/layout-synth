import { validatePage } from '@layout-synth/layout';
import { describe, expect, it } from 'vitest';
import { derivePage } from '../src/model/page';
import { randomDoc, sampleDoc, websiteDoc } from '../src/model/samples';
import { RANDOM_TEST_PAGES } from '../src/model/testPages';

describe('sample content', () => {
  it.each([['sample', sampleDoc], ['website', websiteDoc]])('gives a %s page that lays out every block', (_, make) => {
    const doc = make('p');
    const { page, problems } = derivePage(doc);
    expect(problems.size).toBe(0);
    expect(page.blocks).toHaveLength(doc.blocks.length);
    expect(() => validatePage(page)).not.toThrow();
  });

  it.each(RANDOM_TEST_PAGES.map((r) => [r.seed, r.blocks]))('gives a valid random page for seed %i with %i blocks', (seed, blocks) => {
    const doc = randomDoc('p', { seed, blocks });
    const { page, problems } = derivePage(doc);
    expect(problems.size).toBe(0);
    expect(page.blocks).toHaveLength(blocks);
    expect(() => validatePage(page)).not.toThrow();
    expect(randomDoc('p', { seed, blocks })).toEqual(doc);
  });
});
