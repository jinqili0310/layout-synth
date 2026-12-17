/**
 * Home is the home page (R37, docs/editor/starter.md). A browser whose pages all came from the engine samples (the
 * explainer `sampleDoc`, "Sample page", or the website sample `websiteDoc`), and that never had the starter, gets the
 * starter site once: the samples still exactly as the editor made them go, an edited one stays as an ordinary page
 * after the starter's, and Home opens. An empty store opens Home, never the explainer, unless `?sample=engine` asks.
 */
import { newId } from '../ids';
import type { EditorDoc } from './doc';
import { sampleDoc, websiteDoc } from './samples';
import type { Site } from './site';
import { migratedSite, readSite, SITE_KEY } from './siteStore';
import { OFF_MENU, STARTER_HOME, starterSite } from './starter';
import { home } from './starterPages';
import { PageStore, readDoc, type KeyValueStorage } from './storage';
import { hideFromMenu, isTestPage } from './testPages';

/** Set once the sample clean-up has been offered, so a reload after undoing it does not run it again. */
export const SAMPLE_CLEANUP_KEY = 'layout-editor:sample-cleanup';

const SAMPLES: readonly ((id: string) => EditorDoc)[] = [sampleDoc, websiteDoc];

export interface SamplePlan {
  added: EditorDoc[];
  removed: string[];
  open: string;
  /** The page order after the change: the starter's pages, then the kept samples. */
  order: string[];
  /** Opens `open` even when the open page stays. */
  switchTo: true;
  site(site: Site): Site;
}

/** The page as storage gives it back, so a stored page and a fixture compare the same way. */
function asStored(doc: EditorDoc): string {
  return JSON.stringify(readDoc(JSON.parse(JSON.stringify(doc))));
}

/** The sample this page was made from: at least half of the sample's blocks are still there, by id and kind. */
export function sampleOf(doc: EditorDoc): EditorDoc | undefined {
  const kinds = new Map(doc.blocks.map((b) => [b.id, b.kind]));
  return SAMPLES.map((make) => make(doc.id)).find((sample) => {
    const kept = sample.blocks.filter((b) => kinds.get(b.id) === b.kind).length;
    return kept * 2 >= sample.blocks.length;
  });
}

/** The site after the change: a site the user never changed becomes the starter's, any other keeps its settings. */
function nextSite(fresh: boolean, removed: readonly string[]) {
  return (site: Site): Site => {
    // In the order storage reads it back, so the stored site is the one a fresh visitor's reload stores.
    if (fresh) return readSite(starterSite().site) ?? starterSite().site;
    const kept = (site.hidden ?? []).filter((id) => !removed.includes(id));
    const trimmed: Site = { ...site, hidden: kept };
    if (kept.length === 0) delete trimmed.hidden;
    return hideFromMenu(trimmed, OFF_MENU);
  };
}

function siteUntouched(storage: KeyValueStorage, store: PageStore): boolean {
  const text = storage.getItem(SITE_KEY);
  return text === null || text === JSON.stringify(migratedSite(store));
}

/**
 * What to change in a browser whose pages are all engine samples, or undefined. Runs once per browser, decided by
 * its own marker; `?sample=engine` marks it without a change, since that browser asked for the explainer. A browser
 * with a starter page, a test page or a page of the user's own is left alone.
 */
export function samplePlan(storage: KeyValueStorage, query: URLSearchParams): SamplePlan | undefined {
  if (storage.getItem(SAMPLE_CLEANUP_KEY) !== null) return undefined;
  storage.setItem(SAMPLE_CLEANUP_KEY, '1');
  if (query.get('sample') === 'engine') return undefined;
  const store = new PageStore(storage);
  const pages = starterSite().pages;
  const starterIds = pages.map((d) => d.id);
  const ids = store.index().pages.map((p) => p.id);
  if (ids.length === 0 || ids.some((id) => starterIds.includes(id) || isTestPage(id))) return undefined;
  const removed: string[] = [];
  for (const id of ids) {
    const doc = store.load(id);
    const sample = doc && sampleOf(doc);
    if (!doc || !sample) return undefined;
    if (JSON.stringify(doc) === asStored(sample)) removed.push(id);
  }
  const kept = ids.filter((id) => !removed.includes(id));
  return { added: pages, removed, open: STARTER_HOME, order: [...starterIds, ...kept], switchTo: true, site: nextSite(siteUntouched(storage, store), removed) };
}

/** The page an empty store opens: Home, or the engine explainer when `?sample=engine` asks for it. */
export function emptyStoreDoc(search: string): EditorDoc {
  return new URLSearchParams(search).get('sample') === 'engine' ? sampleDoc(newId('p')) : home();
}
