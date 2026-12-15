/**
 * Moves a browser that has an older landing site to the current one (R27, docs/editor/test-pages.md): the test
 * pages that R26 put on it go, but only those still exactly as the tests build them (a page the user edited stays),
 * and the starter's ecommerce pages it lacks are added. Version 3 (G4) then rewrites starter text that is too wide
 * in one of the Look fonts, but only where it is still the starter's own text. It runs once per browser, decided by
 * the starter version, and the editor applies it as one undo step (useDocuments `replacePages`).
 */
import type { EditorDoc } from './doc';
import type { Site } from './site';
import { FIRST_STARTER_IDS, OFF_MENU, STARTER_HOME, STARTER_KEY, STARTER_VERSION, starterPages } from './starter';
import { fixedStarterPages } from './starterFixes';
import { PageStore, readDoc, type KeyValueStorage } from './storage';
import { hideFromMenu, isTestPage, testPages } from './testPages';

export interface LandingPlan {
  added: EditorDoc[];
  removed: string[];
  /** The page to open when the open page is removed. */
  open: string;
  site(site: Site): Site;
}

/** The page as storage gives it back, so a stored page and a fixture compare the same way. */
function asStored(doc: EditorDoc): string {
  return JSON.stringify(readDoc(JSON.parse(JSON.stringify(doc))));
}

/** The stored test pages that are still exactly their fixture. */
export function unchangedTestPages(store: PageStore): string[] {
  const fixtures = new Map(testPages().map((doc) => [doc.id, doc]));
  return store.index().pages.flatMap((summary) => {
    const fixture = fixtures.get(summary.id);
    const stored = store.load(summary.id);
    return fixture && stored && JSON.stringify(stored) === asStored(fixture) ? [summary.id] : [];
  });
}

function nextSite(removed: readonly string[], added: readonly EditorDoc[]) {
  const addedIds = new Set(added.map((d) => d.id));
  return (site: Site): Site => {
    const kept = (site.hidden ?? []).filter((id) => !removed.includes(id));
    const trimmed: Site = { ...site, hidden: kept };
    if (kept.length === 0) delete trimmed.hidden;
    const off = OFF_MENU.filter((id) => addedIds.has(id) || id === STARTER_HOME);
    const out = hideFromMenu(trimmed, off);
    return JSON.stringify(out) === JSON.stringify(site) ? site : out;
  };
}

/**
 * What to change in this browser, or undefined when nothing: once the starter version is current, and in a browser
 * that never had the starter (an engine sample, or the user's own site from before it). Marks the version either way.
 */
export function landingPlan(storage: KeyValueStorage, search: string): LandingPlan | undefined {
  const query = new URLSearchParams(search);
  const version = storage.getItem(STARTER_KEY);
  if (query.get('seed') === 'r26' || version === STARTER_VERSION) return undefined;
  const store = new PageStore(storage);
  const ids = store.index().pages.map((p) => p.id);
  storage.setItem(STARTER_KEY, STARTER_VERSION);
  if (!ids.some((id) => FIRST_STARTER_IDS.includes(id) || isTestPage(id))) return undefined;
  const merchant = version === null || version < '2';
  const removed = merchant ? unchangedTestPages(store) : [];
  const fixed = fixedStarterPages(store);
  const added = [...(merchant ? starterPages().filter((doc) => !ids.includes(doc.id)) : []), ...fixed];
  if (removed.length === 0 && added.length === 0) return undefined;
  const left = ids.filter((id) => !removed.includes(id));
  const open = left.includes(STARTER_HOME) ? STARTER_HOME : left[0] ?? added[0]?.id ?? STARTER_HOME;
  return { added, removed: [...removed, ...fixed.map((d) => d.id)], open, site: nextSite(removed, added) };
}
