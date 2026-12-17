/** Preview as a visitor's site (docs/editor/preview.md): where the starter's links and buttons go, the bag's total, device frames. */
import { describe, expect, it } from 'vitest';
import { cartTotal } from '../src/export/cart';
import { buildPageHtml } from '../src/export/html';
import { pageTargets, pageFor, thanksPage, type PageTargets } from '../src/export/targets';
import type { ExportedPage } from '../src/export/types';
import { derivePage } from '../src/model/page';
import { composePage } from '../src/model/site';
import { starterSite } from '../src/model/starter';
import { deviceById, fitScale, frameSize } from '../src/ui/devices';

const { site, pages } = starterSite();
const summaries = pages.map((p) => ({ id: p.id, title: p.title }));

function targetsOf(id: string): PageTargets {
  const doc = pages.find((p) => p.id === id);
  if (!doc) throw new Error(`no starter page ${id}`);
  return pageTargets({ id, title: doc.title }, derivePage(composePage(doc, site, summaries)).page.blocks, summaries);
}

describe('starter targets', () => {
  it('sends every menu and footer link to a page of the site', () => {
    for (const { id } of summaries) {
      const { links } = targetsOf(id);
      const navigation = Object.entries(links).filter(([block]) => block === 'site-top' || block === 'site-footer');
      expect(navigation.length, id).toBe(2);
      for (const [, targets] of navigation) for (const t of targets) expect(t && 'page' in t, `${id} ${JSON.stringify(t)}`).toBe(true);
    }
    expect(targetsOf('home').links['site-top']?.[0]).toEqual({ page: 'home' });
  });

  it('opens pages from buttons, cards and pictures, and scrolls to a heading for a button naming one', () => {
    const home = targetsOf('home').links;
    expect(home['home-hero']).toEqual([{ page: 'shop' }, { anchor: 'home-visit' }]);
    expect(home['home-ridge']).toEqual([{ page: 'ridge' }]);
    expect(home['home-ridge-pic']).toEqual([{ page: 'ridge' }]);
    expect(targetsOf('shop').links['shop-club-price']).toEqual([{ page: 'club' }]);
    expect(targetsOf('faq').links['faq-help']).toEqual([{ page: 'contact' }, { page: 'shipping' }]);
    expect(targetsOf('thanks').links['thanks-back']).toEqual([{ page: 'shop' }, { page: 'club' }]);
  });

  it('makes a product page\'s unresolved row its options and its buying words Add to the bag', () => {
    const ridge = targetsOf('ridge');
    expect(ridge.product).toEqual({ name: 'Ridge single origin', price: '$18', detail: '250 g bag' });
    expect(ridge.links['ridge-grinds']?.every((t) => t !== null && 'action' in t && t.action === 'choose')).toBe(true);
    expect(ridge.links['ridge-buy']).toEqual([{ action: 'add' }, { action: 'add' }]);
    const club = targetsOf('club');
    expect(club.links['club-join']).toEqual([{ action: 'add' }, { page: 'gifts' }]);
    expect(targetsOf('contact').links['contact-form']).toEqual([{ action: 'submit' }]);
  });

  it('matches a label to the page sharing most of its words, and ends orders on Thank you', () => {
    expect(pageFor('Brewing', summaries)).toBe('guide');
    expect(pageFor('Returns', summaries)).toBe('shipping');
    expect(pageFor('Elsewhere', summaries)).toBeUndefined();
    expect(thanksPage(summaries)).toBe('thanks');
  });
});

describe('cartTotal', () => {
  it('adds prices written the same way and gives up on mixed ones', () => {
    expect(cartTotal([{ name: 'a', price: '$18' }, { name: 'b', price: '$28.50' }])).toBe('$46.50');
    expect(cartTotal([{ name: 'a', price: '$18' }, { name: 'b', price: '€5' }])).toBeUndefined();
    expect(cartTotal([])).toBeUndefined();
  });
});

describe('site bundle', () => {
  it('carries the other pages and each Look\'s CSS, and only when asked', () => {
    const page: ExportedPage = { title: 'Home', heuristic: { kind: 'golden' }, layout: { boxes: [] } as unknown as ExportedPage['layout'], blocks: [], images: {} };
    const assets = { css: '', fontUrls: {}, runtime: '' };
    const html = buildPageHtml(page, assets, { pages: [{ ...page, title: 'Shop' }], themes: { a: '.lp-page{--lp-bg:#fff}' } });
    const data = /id="site-data">(.*?)<\/script>/.exec(html)?.[1] ?? '';
    expect(JSON.parse(data)).toEqual({ pages: [{ ...page, title: 'Shop' }], themes: { a: '.lp-page{--lp-bg:#fff}' } });
    expect(buildPageHtml(page, assets)).not.toContain('site-data');
  });
});

describe('device frames', () => {
  it('turns phones and tablets on their side, not laptops, and scales a frame down to fit, never up', () => {
    expect(frameSize(deviceById('phone'), true)).toEqual({ width: 844, height: 390 });
    expect(frameSize(deviceById('laptop'), true)).toEqual({ width: 1440, height: 900 });
    expect(frameSize(deviceById('fit'), false)).toBeUndefined();
    expect(fitScale({ width: 1920, height: 1080 }, { width: 992, height: 1000 }, 16)).toBe(0.5);
    expect(fitScale({ width: 390, height: 844 }, { width: 2000, height: 2000 })).toBe(1);
  });
});
