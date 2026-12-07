import { validatePage } from '@layout-synth/layout';
import { describe, expect, it } from 'vitest';
import { derivePage } from '../src/model/page';
import { randomDoc, sampleDoc } from '../src/model/samples';

describe('sample content', () => {
  it('gives a sample page that lays out every block', () => {
    const doc = sampleDoc('p');
    const { page, problems } = derivePage(doc);
    expect(problems.size).toBe(0);
    expect(page.blocks).toHaveLength(doc.blocks.length);
    expect(() => validatePage(page)).not.toThrow();
  });

  it.each([[1, 30], [2, 200], [3, 1000]])('gives a valid random page for seed %i with %i blocks', (seed, blocks) => {
    const doc = randomDoc('p', { seed, blocks });
    const { page, problems } = derivePage(doc);
    expect(problems.size).toBe(0);
    expect(page.blocks).toHaveLength(blocks);
    expect(() => validatePage(page)).not.toThrow();
    expect(randomDoc('p', { seed, blocks })).toEqual(doc);
  });
});
