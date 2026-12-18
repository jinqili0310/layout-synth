import { describe, expect, it } from 'vitest';
import { pageTargets } from '../src/export/targets';
import { emptyDoc } from '../src/model/doc';
import { addLink, addPageLink, addWebLink, dropLink, editMenu, inMenu, moveLink, moveLinkTo, pagesOffMenu, relabelLink, removeLink, retargetLink, retargetWeb, setInMenu, setWebUrl } from '../src/model/menu';
import { composePage, labelProblem, menuEntries, menuLinks, SITE_TOP, type Site, type SitePage } from '../src/model/site';
import { readSite } from '../src/model/siteStore';
import { derivePage } from '../src/model/page';

const pages: SitePage[] = [{ id: 'home', title: 'Home' }, { id: 'shop', title: 'Shop' }, { id: 'about', title: 'About us' }, { id: 'faq', title: 'FAQ' }];
const site: Site = { name: 'Harbour', top: true, hidden: ['faq'] };

describe('the menu as the site’s own list', () => {
  it('starts as the links the menu showed, and leaves the hidden list behind', () => {
    const edited = editMenu(site, pages, (links) => links);
    expect(edited.menu).toEqual([{ page: 'home' }, { page: 'shop' }, { page: 'about' }]);
    expect(edited.hidden).toBeUndefined();
    expect(menuLinks(edited, pages)).toEqual(menuLinks(site, pages));
  });

  it('adds, removes, moves, relabels and retargets links', () => {
    let s = addLink(site, pages, 'faq');
    expect(menuLinks(s, pages)).toEqual(['Home', 'Shop', 'About us', 'FAQ']);
    s = removeLink(s, pages, 0);
    s = moveLink(s, pages, 2, -2);
    expect(menuLinks(s, pages)).toEqual(['FAQ', 'Shop', 'About us']);
    s = relabelLink(s, pages, 1, 'Beans');
    s = retargetLink(s, pages, 2, 'home');
    expect(menuEntries(s, pages)).toEqual([{ page: 'faq', label: 'FAQ' }, { page: 'shop', label: 'Beans', custom: 'Beans' }, { page: 'home', label: 'Home' }]);
    expect(menuLinks(relabelLink(s, pages, 1, '  '), pages)[1]).toBe('Shop');
    expect(moveLink(s, pages, 0, -1)).toEqual(s);
    expect(retargetLink(s, pages, 0, 'shop').menu).toEqual(s.menu);
  });

  it('follows renamed pages unless relabelled, drops deleted pages, and leaves new pages out', () => {
    const s = relabelLink(editMenu(site, pages, (l) => l), pages, 2, 'Our story');
    const renamed = pages.map((p) => (p.id === 'shop' ? { ...p, title: 'Store' } : p.id === 'about' ? { ...p, title: 'About' } : p));
    expect(menuLinks(s, renamed)).toEqual(['Home', 'Store', 'Our story']);
    expect(menuLinks(s, pages.filter((p) => p.id !== 'shop'))).toEqual(['Home', 'Our story']);
    expect(menuLinks(s, [...pages, { id: 'new', title: 'Contact' }])).toEqual(['Home', 'Shop', 'Our story']);
    expect(menuLinks(site, [...pages, { id: 'new', title: 'Contact' }])).toEqual(['Home', 'Shop', 'About us', 'Contact']);
  });

  it('holds at most six links, and may have none', () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, title: `Page ${i}` }));
    const full: Site = { name: 'Harbour', top: true, menu: many.slice(0, 6).map((p) => ({ page: p.id })) };
    expect(pagesOffMenu(full, many)).toEqual([]);
    expect(addLink(full, many, 'p7').menu).toHaveLength(6);
    const none = [0, 1, 2, 3, 4, 5].reduce((s) => removeLink(s, many, 0), full);
    expect(none.menu).toEqual([]);
    expect(composePage(emptyDoc('p0', 'Page 0'), none, many).blocks[0]).toMatchObject({ kind: 'menu', links: [] });
  });

  it('keeps the page title on a link whose label breaks the label rules', () => {
    const long = 'A label that is far too long for any menu bar to hold';
    const wide = 'WWWWWWWWWWWWWWWWWWW';
    expect(labelProblem(long)).toMatch(/too long/);
    expect(labelProblem(wide)).toMatch(/too wide/);
    expect(labelProblem('Beans')).toBeUndefined();
    const s = relabelLink(relabelLink(site, pages, 0, long), pages, 1, wide);
    expect(menuLinks(s, pages)).toEqual(['Home', 'Shop', 'About us']);
    expect(menuEntries(s, pages)[0]?.custom).toBe(long);
  });

  it('puts a page in or out of the menu from its card, in either mode', () => {
    expect(setInMenu(site, pages, 'faq', true)).toEqual({ name: 'Harbour', top: true });
    expect(setInMenu(site, pages, 'shop', false).hidden).toEqual(['faq', 'shop']);
    const own = editMenu(site, pages, (l) => l);
    expect(setInMenu(own, pages, 'faq', true).menu?.at(-1)).toEqual({ page: 'faq' });
    expect(inMenu(setInMenu(own, pages, 'shop', false), pages, 'shop')).toBe(false);
    expect(setInMenu(own, pages, 'shop', true)).toBe(own);
  });
});

describe('a stored menu', () => {
  it('round-trips and drops broken links', () => {
    const stored = { name: 'Harbour', top: true, menu: [{ page: 'shop', label: 'Beans' }, { page: 'about' }, { label: 'x' }, 'faq'] };
    expect(readSite(JSON.parse(JSON.stringify(stored)))?.menu).toEqual([{ page: 'shop', label: 'Beans' }, { page: 'about' }]);
  });
});

describe('menu links in Preview', () => {
  it('go to the pages they link to, whatever their labels say', () => {
    const s = relabelLink(relabelLink(editMenu(site, pages, (l) => [l[2] ?? { page: 'about' }, l[1] ?? { page: 'shop' }]), pages, 0, 'Our story'), pages, 1, 'Beans');
    const doc = composePage(emptyDoc('home', 'Home'), s, pages);
    const blocks = derivePage(doc).page.blocks;
    const menu = menuEntries(s, pages).map((e) => e.page);
    expect(pageTargets({ id: 'home', title: 'Home' }, blocks, pages, { menu }).links[SITE_TOP]).toEqual([{ page: 'home' }, { page: 'about' }, { page: 'shop' }]);
  });
});

describe('web links in the menu', () => {
  const url = 'https://www.instagram.com/harbour';

  it('are added, relabelled, readdressed and moved, kept with an invalid address, and survive deleted pages', () => {
    let s = addWebLink(site, pages, url, '');
    expect(menuEntries(s, pages).at(-1)).toEqual({ page: '', label: 'Instagram', custom: '', url });
    s = relabelLink(s, pages, 3, 'Follow us');
    s = setWebUrl(s, pages, 3, 'instagram');
    expect(menuEntries(s, pages).at(-1)).toEqual({ page: '', label: 'Follow us', custom: 'Follow us', url: 'instagram' });
    s = moveLink(s, pages, 3, -3);
    expect(menuLinks(s, [])).toEqual(['Follow us']);
    expect(setInMenu(s, pages, 'faq', true).menu?.at(-1)).toEqual({ page: 'faq' });
  });

  it('round-trip through storage and go to their address in a new tab, or nowhere when it is not valid', () => {
    const s = addWebLink(addWebLink(site, pages, url, 'Instagram'), pages, 'http://x.com', 'Old');
    expect(readSite(JSON.parse(JSON.stringify(s)))).toEqual(s);
    const blocks = derivePage(composePage(emptyDoc('home', 'Home'), s, pages)).page.blocks;
    const menu = menuEntries(s, pages).map((e) => (e.url === undefined ? e.page : { url: e.url }));
    const links = pageTargets({ id: 'home', title: 'Home' }, blocks, pages, { menu }).links[SITE_TOP];
    expect(links?.slice(-2)).toEqual([{ href: url, external: true }, { broken: expect.any(String) }]);
  });
});

describe('the one ordered list of menu links (R58)', () => {
  it('moves a link to any place in one edit', () => {
    expect(menuLinks(moveLinkTo(site, pages, 0, 2), pages)).toEqual(['Shop', 'About us', 'Home']);
    expect(menuLinks(moveLinkTo(site, pages, 2, 0), pages)).toEqual(['About us', 'Home', 'Shop']);
    expect(moveLinkTo(site, pages, 1, 1)).toBe(site);
    expect(moveLinkTo(site, pages, 0, 9)).toBe(site);
  });

  it('removes and adds page links without leaving the pages while the menu follows them', () => {
    const off = dropLink(site, pages, 1);
    expect(off.menu).toBeUndefined();
    expect(menuLinks(off, pages)).toEqual(['Home', 'About us']);
    expect(menuLinks(addPageLink(off, pages, 'shop'), pages)).toEqual(['Home', 'Shop', 'About us']);
    const own = moveLinkTo(site, pages, 0, 2);
    expect(menuLinks(addPageLink(dropLink(own, pages, 0), pages, 'shop'), pages)).toEqual(['About us', 'Home', 'Shop']);
  });

  it('turns a page link into a web link and back, keeping the label it shows', () => {
    const web = retargetWeb(site, pages, 1, 'https://example.com');
    expect(menuEntries(web, pages)[1]).toEqual({ page: '', label: 'Shop', custom: 'Shop', url: 'https://example.com' });
    expect(menuEntries(retargetLink(web, pages, 1, 'faq'), pages)[1]).toEqual({ page: 'faq', label: 'FAQ' });
    expect(menuEntries(retargetWeb(web, pages, 1, 'https://x.org'), pages)[1]?.url).toBe('https://x.org');
  });
});
