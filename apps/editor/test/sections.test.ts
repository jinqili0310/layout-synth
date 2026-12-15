import { describe, expect, it } from 'vitest';
import type { DocBlock } from '../src/model/doc';
import { newSectionSpots, sectionEnd, sectionGroups, sectionKeys, sectionName, sectionSpans } from '../src/model/sections';
import { SITE_FOOTER, SITE_TOP } from '../src/model/site';

const blocks: DocBlock[] = [
  { id: SITE_TOP, kind: 'menu', brand: 'Shop', links: ['Home'] },
  { id: 'x', kind: 'text', text: 'Hello' },
  { id: 'h', kind: 'heading', level: 2, text: 'Prices' },
  { id: 'a', kind: 'text', text: 'One' },
  { id: 'g', kind: 'heading', level: 2, text: '' },
  { id: SITE_FOOTER, kind: 'footer', text: '© Shop', links: [] },
];

describe('section outline', () => {
  it('groups blocks by section, with the site top and footer as shared sections', () => {
    expect(sectionGroups(blocks)).toEqual([
      { key: SITE_TOP, shared: true, ids: [SITE_TOP] },
      { key: 'start', shared: false, ids: ['x'] },
      { key: 'h', shared: false, ids: ['h', 'a'] },
      { key: 'g', shared: false, ids: ['g'] },
      { key: SITE_FOOTER, shared: true, ids: [SITE_FOOTER] },
    ]);
  });

  it('names a section after its heading', () => {
    expect(['start', 'h', 'g', SITE_TOP, SITE_FOOTER].map((k) => sectionName(k, blocks))).toEqual(['Intro', 'Prices', 'Untitled section', 'Top of every page', 'Footer']);
  });

  it('adds at the end of a section and opens new sections above each one and above the footer', () => {
    const groups = sectionGroups(blocks);
    expect(groups[2] && sectionEnd(groups[2])).toEqual({ id: 'a', where: 'after' });
    expect(newSectionSpots(groups).map((s) => [s.at.id, s.at.where, s.before])).toEqual([
      ['x', 'before', 'start'], ['h', 'before', 'h'], ['g', 'before', 'g'], [SITE_FOOTER, 'before', undefined],
    ]);
    const noFooter = sectionGroups(blocks.slice(0, -1));
    expect(newSectionSpots(noFooter).at(-1)?.at).toEqual({ id: 'g', where: 'after' });
  });

  it('spans every section from halfway to its neighbours', () => {
    const boxes = [{ id: 'x', y: 0, height: 40 }, { id: 'h', y: 60, height: 30 }, { id: 'a', y: 110, height: 90 }];
    expect(sectionSpans(boxes, sectionKeys(blocks), 40)).toEqual([
      { key: 'start', top: -40, height: 90 }, { key: 'h', top: 50, height: 190 },
    ]);
  });
});
