import { describe, expect, it } from 'vitest';
import { BAR_GAP, BAR_NARROW, BAR_WIDE, RAIL_GAP, RAIL_WIDTH, sectionBarPlace, type Rect } from '../src/model/sectionBarPlace';

const section = { left: 0, top: 100, right: 1000, bottom: 300 };
const base = { section, barHeight: 36, inset: 12, view: { top: 0, bottom: 800 }, bounds: { top: -30, left: -32, right: 1032 } };
const place = (obstacles: Rect[], over: Partial<typeof base> = {}) => sectionBarPlace({ ...base, ...over, obstacles });
/** The bar's box in its region: `inset` in from the top and the right, as wide as `w`. */
const barIn = (r: Rect, w = BAR_NARROW): Rect => ({ left: r.right - 12 - w, top: r.top + 12, right: r.right - 12, bottom: r.top + 48 });
/** The widest the bar can be in a region: its widest, or the region less its insets. */
const widest = (r: Rect): number => Math.min(BAR_WIDE, r.right - r.left - 24);
const crosses = (a: Rect, b: Rect): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

describe('sectionBarPlace (R57, R61)', () => {
  it('sits inside the section top right when nothing is there', () => {
    const block = { left: 100, top: 160, right: 900, bottom: 280 };
    expect(place([block])).toEqual({ where: 'inside', region: { left: 0, right: 1000, top: 100, bottom: 300 } });
  });

  it('goes right of a block at the top left, never over it', () => {
    const block = { left: 40, top: 110, right: 500, bottom: 280 };
    const got = place([block]);
    expect(got.where).toBe('inside');
    expect(crosses(barIn(got.region, widest(got.region)), block)).toBe(false);
  });

  it('goes above the section when a full-width block fills its top, beside the selection label', () => {
    const block = { left: 40, top: 100, right: 960, bottom: 280 };
    const label = { left: 36, top: 72, right: 700, bottom: 96 };
    const got = place([block, label]);
    expect(got.where).toBe('above');
    expect(got.region.bottom - 12).toBe(100 - BAR_GAP);
    expect(crosses(barIn(got.region, widest(got.region)), label)).toBe(false);
  });

  it('goes above a first block that starts a little above the section top, on its label\'s line', () => {
    const block = { left: 40, top: 96, right: 960, bottom: 280 };
    const label = { left: 36, top: 72, right: 300, bottom: 96 };
    const got = place([block, label], { bounds: { top: 50, left: -32, right: 1032 } });
    expect(got.where).toBe('above');
    expect(got.region.top + 12).toBe(96 - 4 - 36);
  });

  it('goes below the section when there is no room above', () => {
    const block = { left: 40, top: 100, right: 960, bottom: 300 };
    const got = place([block], { bounds: { top: 80, left: -32, right: 1032 } });
    expect(got).toEqual({ where: 'below', region: { left: 0, right: 1000, top: 300 + BAR_GAP - 12, bottom: 300 + BAR_GAP + 48 } });
  });

  it('does not go below a section whose bottom is past the view, where the bar would not show', () => {
    const block = { left: 40, top: 100, right: 960, bottom: 300 };
    const got = place([block], { bounds: { top: 80, left: -32, right: 1032 }, view: { top: 0, bottom: 320 } });
    expect(got.where).toBe('rail');
    expect(got.region.top + 12).toBeLessThan(320);
  });

  it('goes beside a zoomed-out page when above and below are full', () => {
    const blocks = [{ left: 0, top: 0, right: 300, bottom: 1000 }];
    const got = place(blocks, { section: { left: 0, top: 100, right: 300, bottom: 140 }, bounds: { top: -30, left: -32, right: 700 } });
    expect(got.where).toBe('beside');
    expect(got.region.left).toBe(300 + BAR_GAP - 12);
  });

  it('folds into a rail in the margin right of a page packed full, below any chrome there', () => {
    const blocks = [{ left: 40, top: -40, right: 960, bottom: 500 }, { left: 40, top: 520, right: 960, bottom: 900 }];
    expect(place(blocks)).toEqual({ where: 'rail', region: { left: 1000 + RAIL_GAP, right: 1000 + RAIL_GAP + RAIL_WIDTH, top: 100 - 12, bottom: 300 } });
    const plus = { left: 990, top: 90, right: 1012, bottom: 112 };
    expect(place([...blocks, plus]).region.top).toBe(112 + 4 - 12);
  });

  it('otherwise takes the nearest free place along the right edge, past the page end at worst', () => {
    const blocks = [{ left: 0, top: -40, right: 1000, bottom: 500 }, { left: 0, top: 520, right: 1000, bottom: 900 }];
    const got = place(blocks, { bounds: { top: -30, left: -32, right: 1010 } });
    expect(got.where).toBe('nearest');
    expect(got.region.top + 12).toBe(900 + 4);
  });

  it('reaches left of a section too narrow for it, into the canvas, else goes beside it', () => {
    const narrow = { left: 0, top: 100, right: 100, bottom: 300 };
    expect(place([], { section: narrow }).where).toBe('beside');
    expect(place([], { section: narrow, bounds: { top: -30, left: -400, right: 1032 } }).region.left).toBe(100 - 24 - BAR_NARROW);
  });

  it('once the section top has scrolled away, goes by what shows of it, sticky to its bottom, never above the view', () => {
    const tall = { ...section, bottom: 2000 };
    expect(place([], { section: tall, view: { top: 600, bottom: 1400 } })).toEqual({ where: 'inside', region: { left: 0, right: 1000, top: 600, bottom: 2000 } });
    const full = [{ left: 40, top: 100, right: 960, bottom: 2000 }];
    const got = place(full, { section: tall, view: { top: 600, bottom: 1400 }, bounds: { top: -30, left: -32, right: 1400 } });
    expect(place(full, { section: tall, view: { top: 600, bottom: 1400 } }).where).toBe('rail');
    expect(got.where).toBe('beside');
    expect(got.region.top + 12).toBe(600);
    expect(got.region.bottom).toBe(2000);
    const packed = { section: tall, view: { top: 600, bottom: 1400 }, bounds: { top: -30, left: -32, right: 1010 } };
    expect(place(full, packed)).toEqual(place(full, { section: tall, bounds: packed.bounds }));
  });
});
