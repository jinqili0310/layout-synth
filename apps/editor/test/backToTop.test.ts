import { describe, expect, it } from 'vitest';
import themes from '../../../docs/editor/themes.json';
import { contrast as ratio, PACKS } from '../src/theme/packs';
import { liftedBottom, readBackToTop, topButtonMetrics, topButtonShown, withBackToTop } from '../src/model/backToTop';
import type { Site } from '../src/model/site';
import { readSite } from '../src/model/siteStore';
import { emptyDoc } from '../src/model/doc';
import { derivePage } from '../src/model/page';
import { liveData } from '../src/ui/siteSources';

const tier = { margin: 24, gutter: 16, textSize: 16, textLineHeight: 24 };
const m = topButtonMetrics(tier);

describe('the back to top setting', () => {
  it('is read only in its own shape; anything else is off', () => {
    expect(readBackToTop({ style: 'icon' })).toEqual({ style: 'icon' });
    expect(readBackToTop({ style: 'label', corner: 'left' })).toEqual({ style: 'label', corner: 'left' });
    expect(readBackToTop({ style: 'label', corner: 'right' })).toEqual({ style: 'label' });
    expect(readBackToTop({ style: 'big' })).toBeUndefined();
    expect(readBackToTop('icon')).toBeUndefined();
  });

  it('is stored before the menu, so a reload stores the same JSON, and turning it off leaves the site as it was', () => {
    const site: Site = { name: 'Harbour', top: true, tones: { 'site-top': 'soft' }, menu: [{ page: 'p1' }] };
    const on = withBackToTop(site, { style: 'label', corner: 'left' });
    const text = JSON.stringify(on);
    expect(Object.keys(on)).toEqual(['name', 'top', 'tones', 'backToTop', 'menu']);
    expect(JSON.stringify(readSite(JSON.parse(text)))).toBe(text);
    expect(JSON.stringify(withBackToTop(on, undefined))).toBe(JSON.stringify(site));
    expect(readSite({ name: 'Harbour', top: false })).toEqual({ name: 'Harbour', top: false });
  });

  it('goes to Download and Preview only when it is on', () => {
    const { page } = derivePage(emptyDoc('p1', 'Home'));
    const self = { id: 'p1', title: 'Home' };
    expect(liveData(self, page, [self], { name: 'S', top: false })).not.toHaveProperty('backToTop');
    expect(liveData(self, page, [self], { name: 'S', top: false, backToTop: { style: 'icon' } }).backToTop).toEqual({ style: 'icon' });
  });
});

describe('the back to top button', () => {
  it('is the scale control: 2 text lines high, one margin in, a gutter clear of what it lifts over', () => {
    expect(m).toEqual({ height: 48, fontSize: 16, lineHeight: 24, inset: 24, gap: 16 });
  });

  it('shows only once the page is scrolled past one screen', () => {
    expect(topButtonShown(0, 900)).toBe(false);
    expect(topButtonShown(900, 900)).toBe(false);
    expect(topButtonShown(901, 900)).toBe(true);
  });

  it('sits one margin up, and is lifted above the footer and the bag when they come into view', () => {
    expect(liftedBottom(m, 900, [])).toBe(24);
    expect(liftedBottom(m, 900, [1200])).toBe(24);
    expect(liftedBottom(m, 900, [700])).toBe(216);
    expect(liftedBottom(m, 900, [700, 840])).toBe(216);
    expect(liftedBottom(m, 900, [880])).toBe(36);
  });

  it('never leaves the window, even when the footer fills it', () => {
    expect(liftedBottom(m, 900, [-200])).toBe(900 - 48 - 24);
  });
});

describe('the back to top colours (page.css: title behind surface, ringed in the page background)', () => {
  const schemes = themes.schemes as Record<string, { bg: string }>;
  for (const pack of PACKS) {
    const roles = pack.roles;
    const fill = roles.title ?? '';
    const ring = roles.background ?? '';
    it(`meet the contrast rules over every section colour in ${pack.id}`, () => {
      expect(ratio(roles.surface ?? '', fill)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(ring, fill)).toBeGreaterThanOrEqual(3);
      for (const scheme of Object.values(schemes)) {
        const bg = roles[scheme.bg] ?? '';
        expect(Math.max(ratio(fill, bg), ratio(ring, bg))).toBeGreaterThanOrEqual(3);
      }
    });
  }
});
