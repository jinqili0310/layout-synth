import { describe, expect, it } from 'vitest';
import { barPlace, compositeNeed, compositeParts, type CompositeBlock } from '@layout-synth/layout';
import { compositeMarks } from '../src/model/compositeMarks';
import { setInMenu } from '../src/model/menu';
import { NAVBAR_CHOICES, NAVBARS, readNavbar, withNavbar } from '../src/model/navbar';
import { siteTopBlock, type Site, type SitePage } from '../src/model/site';
import { readSite } from '../src/model/siteStore';

const pages: SitePage[] = [{ id: 'home', title: 'Home' }, { id: 'shop', title: 'Shop' }, { id: 'about', title: 'About us' }, { id: 'faq', title: 'FAQ' }];
const site: Site = { name: 'Harbour', top: true, hidden: ['faq'], tones: { 'site-top': 'soft' }, backToTop: { style: 'icon' } };

const reloaded = (s: Site) => JSON.stringify(readSite(JSON.parse(JSON.stringify(s))));

function marks(s: Site, width: number) {
  const block = siteTopBlock(s, pages) as CompositeBlock;
  const height = compositeNeed(compositeParts(block), 16, 24, width);
  return compositeMarks(block, 16, 24, width, height);
}

describe('the menu bar arrangement', () => {
  it('offers the original bar and each arrangement the limits name', () => {
    expect(NAVBARS).toEqual(['split', 'middle', 'centred', 'button', 'compact']);
    expect(NAVBAR_CHOICES[0]).toBe('inline');
    expect(readNavbar('centred')).toBe('centred');
    expect(readNavbar('left')).toBeUndefined();
  });

  it('is stored where a reload reads it, and going back to the original bar leaves the site as it was', () => {
    const picked = withNavbar(site, 'button');
    expect(Object.keys(picked)).toEqual(['name', 'top', 'hidden', 'tones', 'navbar', 'backToTop']);
    expect(reloaded(picked)).toBe(JSON.stringify(picked));
    expect(JSON.stringify(withNavbar(picked, 'inline'))).toBe(JSON.stringify(site));
    expect(siteTopBlock(site, pages)).not.toHaveProperty('arrangement');
    expect(siteTopBlock(picked, pages)).toMatchObject({ kind: 'menu', arrangement: 'button', links: ['Home', 'Shop', 'About us'] });
  });

  it('keeps the stored order when a page is ticked or unticked while the menu follows the pages', () => {
    const picked = withNavbar(site, 'split');
    for (const s of [setInMenu(picked, pages, 'faq', true), setInMenu(picked, pages, 'shop', false)]) expect(reloaded(s)).toBe(JSON.stringify(s));
  });

  it('draws its brand and links in order where they fit, and the name and a menu button where they do not', () => {
    const split = withNavbar(site, 'split');
    const wide = marks(split, 1104).filter((m) => m.cls.includes('lc-chip'));
    expect(wide.map((m) => m.text)).toEqual(['Harbour', 'Home', 'Shop', 'About us']);
    expect(marks(split, 1104).some((m) => m.cls.includes('lc-nav-toggle'))).toBe(false);
    const narrow = marks(split, 200);
    expect(narrow.filter((m) => m.cls.includes('lc-chip')).map((m) => m.text)).toEqual(['Harbour']);
    const toggle = narrow.find((m) => m.cls === 'lc-nav-toggle');
    expect(toggle && toggle.left + toggle.width).toBeLessThanOrEqual(200);
  });

  it('draws the first link as a button in the button arrangement', () => {
    const drawn = marks(withNavbar(site, 'button'), 1104);
    expect(drawn.filter((m) => m.cls.includes('lc-nav-button')).map((m) => m.text)).toEqual(['Home']);
  });

  it('places what the solver places', () => {
    const block = siteTopBlock(withNavbar(site, 'centred'), pages) as CompositeBlock;
    const bar = compositeParts(block).find((p) => p.kind === 'bar');
    expect(bar && barPlace(bar as Parameters<typeof barPlace>[0], 16, 1104).form).toBe('centred');
  });
});
