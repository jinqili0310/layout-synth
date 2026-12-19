import { describe, expect, it } from 'vitest';
import { emptyDoc, type EditorDoc } from '../src/model/doc';
import { composePage, linkLabel, menuLinks, newFooter, SITE_FOOTER, SITE_TOP, splitPage, type Site, type SitePage } from '../src/model/site';
import { loadSite, migratedSite, readSite, saveSite, SITE_KEY } from '../src/model/siteStore';
import { PageStore, readDoc, type KeyValueStorage } from '../src/model/storage';

class MemoryStorage implements KeyValueStorage {
  readonly items = new Map<string, string>();
  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }
  removeItem(key: string): void {
    this.items.delete(key);
  }
}

const pages: SitePage[] = [{ id: 'p1', title: 'Home' }, { id: 'p2', title: 'Shop' }, { id: 'p3', title: 'About us' }];
const site: Site = { name: 'Harbour', top: true, footer: { text: 'Harbour Road 1', help: [], note: '\u00A9 Harbour' } };
const page: EditorDoc = { ...emptyDoc('p2', 'Shop'), blocks: [{ id: 'a', kind: 'text', text: 'Hello' }, { id: 'b', kind: 'heading', level: 2, text: 'More' }] };

describe('menu links', () => {
  it('are the page titles in order, and follow pages being added, renamed and deleted', () => {
    expect(menuLinks(site, pages)).toEqual(['Home', 'Shop', 'About us']);
    expect(menuLinks(site, [...pages, { id: 'p4', title: 'Contact' }])).toEqual(['Home', 'Shop', 'About us', 'Contact']);
    expect(menuLinks(site, pages.map((p) => (p.id === 'p2' ? { ...p, title: 'Store' } : p)))).toEqual(['Home', 'Store', 'About us']);
    expect(menuLinks(site, pages.filter((p) => p.id !== 'p3'))).toEqual(['Home', 'Shop']);
  });

  it('leave out hidden pages and stop at six', () => {
    expect(menuLinks({ ...site, hidden: ['p2'] }, pages)).toEqual(['Home', 'About us']);
    const many = Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, title: `Page ${i}` }));
    expect(menuLinks(site, many)).toHaveLength(6);
  });

  it('shorten a long title word by word until it fits a menu label', () => {
    const label = linkLabel('Our extraordinarily comprehensive guide to everything we sell online');
    expect(label.length).toBeLessThanOrEqual(40);
    expect('Our extraordinarily comprehensive guide to everything we sell online'.startsWith(label)).toBe(true);
    expect(linkLabel('')).toBe('Page');
    expect(linkLabel('Shipping & returns')).toBe('Shipping & returns');
    expect(linkLabel('Gift wrapping & handwritten notes')).toBe('Gift wrapping');
  });
});

describe('composePage and splitPage', () => {
  it('add the top first and the footer last, and split back to the identical page', () => {
    const shown = composePage(page, site, pages);
    expect(shown.blocks.map((b) => b.id)).toEqual([SITE_TOP, 'a', 'b', SITE_FOOTER]);
    expect(shown.blocks[0]).toMatchObject({ kind: 'menu', brand: 'Harbour', links: ['Home', 'Shop', 'About us'] });
    const back = splitPage(shown, page, site);
    expect(back.page).toBe(page);
    expect(back.site).toBe(site);
  });

  it('send a brand or footer edit to the site, not the page', () => {
    const shown = composePage(page, site, pages);
    const edited = { ...shown, blocks: shown.blocks.map((b) => (b.kind === 'menu' ? { ...b, brand: 'Orchard' } : b.kind === 'footer' ? { ...b, text: 'Bye' } : b)) };
    const back = splitPage(edited, page, site);
    expect(back.page).toBe(page);
    expect(back.site).toMatchObject({ name: 'Orchard', footer: { text: 'Bye' } });
  });

  it('keep a page edit on the page, with the site blocks taken out wherever they ended up', () => {
    const shown = composePage(page, site, pages);
    const [top, ...rest] = shown.blocks;
    if (!top) throw new Error('no top');
    const moved = { ...shown, blocks: [...rest.slice(0, 1), top, ...rest.slice(1)], title: 'Store' };
    const back = splitPage(moved, page, site);
    expect(back.page.blocks.map((b) => b.id)).toEqual(['a', 'b']);
    expect(back.page.title).toBe('Store');
  });

  it("leave a page's own menu bar and footer in place of the site's", () => {
    const own: EditorDoc = { ...page, blocks: [{ id: 'm', kind: 'menu', brand: 'Old', links: [] }, ...page.blocks, { id: 'f', kind: 'footer', text: 'x', links: [] }] };
    expect(composePage(own, site, pages).blocks.map((b) => b.id)).toEqual(['m', 'a', 'b', 'f']);
  });

  it('keep section colours of the top and footer on the site', () => {
    const shown = composePage(page, site, pages);
    const back = splitPage({ ...shown, tones: { [SITE_TOP]: 'accent', b: 'soft' } }, page, site);
    expect(back.site.tones).toEqual({ [SITE_TOP]: 'accent' });
    expect(back.page.tones).toEqual({ b: 'soft' });
  });
});

describe('site storage', () => {
  it('round-trips, and reads a broken site as absent', () => {
    const storage = new MemoryStorage();
    const store = new PageStore(storage);
    saveSite(storage, { ...site, hidden: ['p3'], tones: { [SITE_FOOTER]: 'soft' } });
    expect(loadSite(storage, store)).toEqual({ ...site, hidden: ['p3'], tones: { [SITE_FOOTER]: 'soft' } });
    expect(readSite({ name: 3, top: true })).toBeUndefined();
  });

  it('migrates pages saved before sites without changing them: the name from a menu bar, the top and footer on (R60)', () => {
    const storage = new MemoryStorage();
    const store = new PageStore(storage);
    const old: EditorDoc = { ...emptyDoc('old', 'Old'), blocks: [{ id: 'm', kind: 'menu', brand: 'Windward', links: ['Home'] }] };
    store.save(old);
    const before = storage.items.get('layout-editor:page:old');
    expect(migratedSite(store)).toEqual({ name: 'Windward', top: true, footer: newFooter('Windward'), tones: { [SITE_FOOTER]: 'inverse' } });
    expect(composePage(old, migratedSite(store), [{ id: 'old', title: 'Old' }]).blocks.map((b) => b.id)).toEqual(['m', SITE_FOOTER]);
    expect(loadSite(storage, store)).toEqual(migratedSite(store));
    expect(storage.items.get('layout-editor:page:old')).toBe(before);
  });

  it('gives a site saved before R60 without a footer the default one once; a footer turned off later stays off', () => {
    const storage = new MemoryStorage();
    const store = new PageStore(storage);
    saveSite(storage, { name: 'My site', top: true, tones: { [SITE_TOP]: 'accent' } });
    const migrated = loadSite(storage, store);
    expect(migrated).toEqual({ name: 'My site', top: true, footer: newFooter('My site'), tones: { [SITE_TOP]: 'accent', [SITE_FOOTER]: 'inverse' } });
    expect(storage.items.get(SITE_KEY)).toBe(JSON.stringify(migrated));
    const off: Site = { name: 'My site', top: true, tones: { [SITE_TOP]: 'accent' } };
    saveSite(storage, off);
    expect(loadSite(storage, store)).toEqual(off);
    expect(loadSite(storage, store)).toEqual(off);
  });

  it('keeps the engine explainer fixture (?sample=engine) bare: no top and no footer', () => {
    const storage = new MemoryStorage();
    const store = new PageStore(storage);
    expect(loadSite(storage, store, '?sample=engine')).toEqual({ name: 'My site', top: false });
    expect(loadSite(new MemoryStorage(), store, '?w=1280')).toEqual(migratedSite(store));
  });

  it("gives a pasted block that uses a site block's id a fresh id", () => {
    const doc = readDoc({ ...emptyDoc('x', 'X'), blocks: [{ id: SITE_TOP, kind: 'text', text: 'hi' }] });
    expect(doc?.blocks[0]?.id).not.toBe(SITE_TOP);
  });
});
