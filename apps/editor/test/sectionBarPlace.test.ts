import { describe, expect, it } from 'vitest';
import { BAR_NARROW, BAR_WIDE, sectionBarRegion } from '../src/model/sectionBarPlace';

const section = { left: 0, top: 100, right: 1000, bottom: 700 };
const base = { section, barHeight: 36, inset: 12, view: { top: 0, bottom: 800 } };

describe('sectionBarRegion (R57)', () => {
  it('is the whole section when nothing is in the bar column', () => {
    const chrome = { left: 10, top: 90, right: 300, bottom: 300 };
    expect(sectionBarRegion({ ...base, obstacles: [chrome] })).toEqual(section);
  });

  it('takes the free stretch below chrome at the section top right', () => {
    const chrome = { left: 700, top: 80, right: 990, bottom: 400 };
    expect(sectionBarRegion({ ...base, obstacles: [chrome] })).toEqual({ ...section, top: 400 });
  });

  it('moves left of chrome that fills the whole right column', () => {
    const chrome = { left: 1000 - BAR_WIDE, top: 50, right: 1000, bottom: 750 };
    expect(sectionBarRegion({ ...base, obstacles: [chrome] })).toEqual({ ...section, right: 1000 - BAR_WIDE });
  });

  it('falls back to the whole section when there is no room anywhere', () => {
    const chrome = { left: BAR_NARROW, top: 50, right: 1000, bottom: 750 };
    expect(sectionBarRegion({ ...base, obstacles: [chrome] })).toEqual(section);
  });
});
