import { describe, expect, it } from 'vitest';
import type { DocBlock } from '../src/model/doc';
import { newSectionSpots, sectionEnd, sectionGroups, sectionKeys, sectionName, sectionSpans } from '../src/model/sections';
import { SITE_FOOTER, SITE_TOP } from '../src/model/site';
import { HYSTERESIS, onScreen, readingLine, readingSection } from '../src/model/readingSection';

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

describe('the section at the reading line (R23)', () => {
  const spans = [
    { key: SITE_TOP, top: -40, height: 100 },
    { key: 'start', top: 60, height: 400 },
    { key: 'h', top: 460, height: 300 },
    { key: SITE_FOOTER, top: 760, height: 200 },
  ];
  const map = { scale: 1, offset: 0 };
  const at = (top: number, previous?: string) => readingSection(spans, { top, height: 300, scrollHeight: 2000 }, map, previous);

  it('names the section crossing a line a third down the view', () => {
    expect(at(300)).toBe('start');
    expect(at(400)).toBe('h');
  });

  it('uses the first and last sections of the page itself at either end, skipping the shared top and footer', () => {
    expect(at(0)).toBe('start');
    expect(at(1700)).toBe('h');
    expect(at(650)).toBe('h');
    expect(at(10)).toBe('start');
  });

  it('holds the previous section until the line is past its edge by the hysteresis', () => {
    const boundary = 460 - 100;
    expect(at(boundary + 10, 'start')).toBe('start');
    expect(at(boundary + HYSTERESIS + 1, 'start')).toBe('h');
    expect(at(boundary - 10, 'h')).toBe('h');
    expect(at(boundary - HYSTERESIS - 1, 'h')).toBe('start');
  });

  it('slides the line to the view edge near either end, so short end sections are still named', () => {
    const short = [
      { key: 'a', top: 0, height: 50 },
      { key: 'b', top: 50, height: 40 },
      { key: 'c', top: 90, height: 610 },
      { key: 'd', top: 700, height: 100 },
      { key: 'e', top: 800, height: 100 },
    ];
    const view = (top: number) => ({ top, height: 300, scrollHeight: 900 });
    expect(readingLine(view(0))).toBe(0);
    expect(readingLine(view(600))).toBe(900);
    expect(readingSection(short, view(30), map)).toBe('b');
    expect(readingSection(short, view(530), map)).toBe('d');
    expect(readingSection(short, view(300), map)).toBe('c');
  });

  it('maps the screen through the canvas scale', () => {
    const half = { scale: 0.5, offset: 32 };
    expect(readingSection(spans, { top: 32 + 230 - 100, height: 300, scrollHeight: 2000 }, half)).toBe('h');
    expect(onScreen(460, 760, { top: 32 + 330, height: 100, scrollHeight: 2000 }, half)).toBe(true);
    expect(onScreen(460, 760, { top: 32 + 380, height: 100, scrollHeight: 2000 }, half)).toBe(false);
    expect(onScreen(460, 760, { top: 32 + 130, height: 100, scrollHeight: 2000 }, half)).toBe(false);
  });
});
