/**
 * Moves a browser that has an older landing site to the current one (R27, docs/editor/test-pages.md): the test
 * pages that R26 put on it go, but only those still exactly as the tests build them (a page the user edited stays),
 * and the starter's ecommerce pages it lacks are added. Version 3 (G4) then rewrites starter text that is too wide
 * in one of the Look fonts, but only where it is still the starter's own text, and version 5 (R45) gives a footer
 * that is still the starter's its branding (starterBrand.ts). The text fixes run once per browser,
 * decided by the starter version; the test-page clean-up once per browser, decided by its own marker (R30). The
 * editor applies a plan as one undo step (useDocuments `replacePages`).
 */
import type { EditorDoc } from './doc';
import { withHelpLinks } from './footerMigrate';
import { samplePlan } from './homePage';
import { withLeftovers } from './leftovers';
import type { Site, SitePage } from './site';
import { loadSite } from './siteStore';
import { hasOldStarterFooter, withStarterBrand } from './starterBrand';
import { FIRST_STARTER_IDS, OFF_MENU, STARTER_HOME, STARTER_KEY, STARTER_VERSION, starterPages } from './starter';
import { fixedStarterPages } from './starterFixes';
import { PageStore, readDoc, type KeyValueStorage } from './storage';
import { hideFromMenu, isTestPage, testPages } from './testPages';

export interface LandingPlan {
  added: EditorDoc[];
  removed: string[];
  /** The page to open when the open page is removed. */
  open: string;
  /** The page order after the change, when it changes. */
  order?: string[];
  /** Opens `open` even when the open page stays. */
  switchTo?: boolean;
  site(site: Site): Site;
  /** What the editor tells the merchant it did, with an Undo (leftovers.ts). */
  notice?: string;
}

/** The page as storage gives it back, so a stored page and a fixture compare the same way. */
function asStored(doc: EditorDoc): string {
  return JSON.stringify(readDoc(JSON.parse(JSON.stringify(doc))));
}

/** The stored test pages that are still exactly their fixture. */
export function unchangedTestPages(store: PageStore): string[] {
  if (!store.index().pages.some((p) => isTestPage(p.id))) return [];
  const fixtures = new Map(testPages().map((doc) => [doc.id, doc]));
  return store.index().pages.flatMap((summary) => {
    const fixture = fixtures.get(summary.id);
    const stored = store.load(summary.id);
    return fixture && stored && JSON.stringify(stored) === asStored(fixture) ? [summary.id] : [];
  });
}

function nextSite(removed: readonly string[], added: readonly EditorDoc[], pages: readonly SitePage[], brand: boolean) {
  const addedIds = new Set(added.map((d) => d.id));
  return (site: Site): Site => {
    const kept = (site.hidden ?? []).filter((id) => !removed.includes(id));
    const trimmed: Site = { ...site, hidden: kept };
    if (kept.length === 0) delete trimmed.hidden;
    if (trimmed.footer) trimmed.footer = withHelpLinks(trimmed.footer, pages);
    const off = OFF_MENU.filter((id) => addedIds.has(id) || id === STARTER_HOME);
    const menu = hideFromMenu(trimmed, off);
    const out = brand ? withStarterBrand(menu) : menu;
    return JSON.stringify(out) === JSON.stringify(site) ? site : out;
  };
}

/** Set once the test-page clean-up has been offered, so a reload after undoing it does not run it again. */
export const CLEANUP_KEY = 'layout-editor:test-cleanup';

/**
 * What to change in this browser, or undefined when nothing. The test-page clean-up is keyed on its own marker, not
 * the starter version (R30: test pages stored after a newer tab had marked the version were never cleaned up), and
 * brings the merchant pages a browser lacks. A browser whose pages are all engine samples gets the starter with Home
 * open first (R37, homePage.ts); one with the user's own site from before the starter is left alone. Marks the
 * version and the clean-ups. Outside developer mode, leftover engine sample and test pages then go too (R52, leftovers.ts).
 */
export function landingPlan(storage: KeyValueStorage, search: string): LandingPlan | undefined {
  const query = new URLSearchParams(search);
  if (query.get('seed') === 'r26') return undefined;
  return withLeftovers(basePlan(storage, query), storage, search);
}

function basePlan(storage: KeyValueStorage, query: URLSearchParams): LandingPlan | undefined {
  const samples = samplePlan(storage, query);
  if (samples) {
    storage.setItem(STARTER_KEY, STARTER_VERSION);
    storage.setItem(CLEANUP_KEY, '1');
    return samples;
  }
  const version = storage.getItem(STARTER_KEY);
  const current = version === STARTER_VERSION;
  const cleaned = storage.getItem(CLEANUP_KEY) !== null;
  if (current && cleaned) return undefined;
  const store = new PageStore(storage);
  const ids = store.index().pages.map((p) => p.id);
  storage.setItem(STARTER_KEY, STARTER_VERSION);
  storage.setItem(CLEANUP_KEY, '1');
  if (!ids.some((id) => FIRST_STARTER_IDS.includes(id) || isTestPage(id))) return undefined;
  const removed = cleaned ? [] : unchangedTestPages(store);
  const merchant = removed.length > 0 || version === null || version < '2';
  const fixed = current ? [] : fixedStarterPages(store);
  const added = [...(merchant ? starterPages().filter((doc) => !ids.includes(doc.id)) : []), ...fixed];
  const left = ids.filter((id) => !removed.includes(id));
  const pages = [...store.index().pages.filter((p) => left.includes(p.id)), ...added].map((p) => ({ id: p.id, title: p.title }));
  // Judged with the pages the plan leaves, so an R26 browser's footer links to the FAQ it is about to get.
  const stored = loadSite(storage, store);
  const brand = !current && stored.footer !== undefined && hasOldStarterFooter({ ...stored, footer: withHelpLinks(stored.footer, pages) });
  if (removed.length === 0 && added.length === 0 && !brand) return undefined;
  const open = left.includes(STARTER_HOME) ? STARTER_HOME : left[0] ?? added[0]?.id ?? STARTER_HOME;
  return { added, removed: [...removed, ...fixed.map((d) => d.id)], open, site: nextSite(removed, added, pages, brand) };
}
