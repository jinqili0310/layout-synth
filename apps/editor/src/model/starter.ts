/**
 * The starter site a new visitor sees (docs/editor/starter.md): Fernwood Coffee, a small roaster, with the pages a
 * real shop has, built from the local data in docs/editor/starter.json. Ids are fixed, so the site is the same on
 * every load. The menu holds the pages a shopper browses; the brand leads Home, and the product page, FAQ,
 * Shipping & returns and Thank you are reached from other pages and the footer, as in a real shop.
 */
import type { EditorDoc } from './doc';
import { club, faq, gifts, guide, product, shipping } from './shopPages';
import type { Site } from './site';
import { saveSite, SITE_KEY } from './siteStore';
import { about, contact, home, shop, STARTER_HOME, thanks } from './starterPages';
import { DATA } from './starterData';
import { PageStore, type KeyValueStorage } from './storage';
import { hideFromMenu, testPages } from './testPages';

export { STARTER_HOME } from './starterPages';

/** Which version of the landing site this browser has; a browser without it is migrated once (landing.ts). */
export const STARTER_KEY = 'layout-editor:starter';
export const STARTER_VERSION = '4';

/** The pages of the first starter (G5), which every R26 browser has. */
export const FIRST_STARTER_IDS: readonly string[] = ['home', 'shop', 'about', 'contact', 'thanks'];

/** Pages left out of the menu. */
export const OFF_MENU: readonly string[] = [STARTER_HOME, 'ridge', 'faq', 'shipping', 'thanks'];

/** The starter's pages, in sidebar order; a fresh copy on every call. */
export function starterPages(): EditorDoc[] {
  return [home(), shop(), product(), gifts(), club(), guide(), about(), contact(), faq(), shipping(), thanks()];
}

/** The starter site and its pages, Home first; a fresh copy on every call. */
export function starterSite(): { site: Site; pages: EditorDoc[] } {
  const { text, help, note } = DATA.site.footer;
  const footer = { text, help: help.map((l) => ({ ...l })), note };
  const site: Site = { name: DATA.site.name, top: true, footer, tones: { 'site-footer': 'inverse' }, hidden: [...OFF_MENU] };
  return { site, pages: starterPages() };
}

function saveAll(storage: KeyValueStorage, pages: readonly EditorDoc[], site: Site): boolean {
  const store = new PageStore(storage);
  for (const doc of pages) {
    if (!store.save(doc).ok) return false;
  }
  store.setCurrent(STARTER_HOME);
  return saveSite(storage, site);
}

/**
 * Stores the starter site when the storage has no pages and no site yet, with Home open; true when it did.
 * `?sample=engine` keeps the storage empty, so the editor opens its explainer page instead. `?seed=r26` (tests only,
 * offered nowhere in the editor) stores what an R26 browser had instead: the first five starter pages and every
 * test page, left out of the menu, without the starter version, so the next load migrates it.
 */
export function seedStarter(storage: KeyValueStorage, search: string): boolean {
  const query = new URLSearchParams(search);
  if (query.get('sample') === 'engine') return false;
  if (new PageStore(storage).index().pages.length > 0 || storage.getItem(SITE_KEY) !== null) return false;
  const { site, pages } = starterSite();
  if (query.get('seed') === 'r26') {
    const first = pages.filter((p) => FIRST_STARTER_IDS.includes(p.id));
    const tests = testPages();
    const old: Site = { ...site, footer: { text: '(c) 2026 Fernwood Coffee. 14 Mill Lane, Bridgeford. Open every day from 7 to 5. Help: FAQ, Shipping & returns, Contact us.' } };
    delete old.hidden;
    return saveAll(storage, [...first, ...tests], hideFromMenu(old, tests.map((d) => d.id)));
  }
  storage.setItem(STARTER_KEY, STARTER_VERSION);
  return saveAll(storage, pages, site);
}
