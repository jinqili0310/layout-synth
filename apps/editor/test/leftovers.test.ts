/** Leftover engine sample and test pages leave a merchant's site once, outside developer mode (R52). */
import { describe, expect, it } from 'vitest';
import type { EditorDoc } from '../src/model/doc';
import { SAMPLE_CLEANUP_KEY } from '../src/model/homePage';
import { CLEANUP_KEY, landingPlan } from '../src/model/landing';
import { LEFTOVER_KEY } from '../src/model/leftovers';
import { sampleDoc, websiteDoc } from '../src/model/samples';
import type { Site } from '../src/model/site';
import { loadSite, SITE_KEY } from '../src/model/siteStore';
import { seedStarter, STARTER_KEY, STARTER_VERSION, starterPages, starterSite } from '../src/model/starter';
import { PageStore, type KeyValueStorage } from '../src/model/storage';
import { testPages } from '../src/model/testPages';

function memory(): KeyValueStorage {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
}

const starterIds = starterPages().map((d) => d.id);

function editedSample(id: string): EditorDoc {
  const sample = sampleDoc(id);
  return { ...sample, blocks: sample.blocks.slice(0, -2) };
}

/** The user's browser after R37: an edited "Sample page" first, then the starter's pages, every marker set. */
function usersBrowser(site?: Partial<Site>): { storage: KeyValueStorage; store: PageStore } {
  const storage = memory();
  const store = new PageStore(storage);
  store.save(editedSample('p-s'));
  for (const doc of starterPages()) store.save(doc);
  store.setCurrent('p-s');
  for (const key of [CLEANUP_KEY, SAMPLE_CLEANUP_KEY]) storage.setItem(key, '1');
  storage.setItem(STARTER_KEY, STARTER_VERSION);
  storage.setItem(SITE_KEY, JSON.stringify({ ...starterSite().site, name: 'My site', ...site }));
  return { storage, store };
}

function applyAll(store: PageStore, plan: ReturnType<typeof landingPlan>): void {
  for (const id of plan?.removed ?? []) store.remove(id);
  for (const doc of plan?.added ?? []) store.save(doc);
  if (plan?.order) store.setOrder(plan.order);
  if (plan?.switchTo) store.setCurrent(plan.open);
}

describe('landingPlan for leftover engine pages (R52)', () => {
  it('removes an edited Sample page from a site that already has the starter, opens Home and says so', () => {
    const { storage, store } = usersBrowser();
    const plan = landingPlan(storage, '?w=1440');
    expect(plan?.removed).toEqual(['p-s']);
    expect(plan?.added).toEqual([]);
    expect(plan?.open).toBe('home');
    expect(plan?.notice).toBe('Removed the engine’s sample page.');
    const site = loadSite(storage, store);
    expect(plan?.site(site)).toBe(site);
    applyAll(store, plan);
    expect(store.index().pages.map((p) => p.id)).toEqual(starterIds);
  });

  it('takes a removed page out of the menu, its hidden list and the footer’s help links', () => {
    const { storage, store } = usersBrowser({ menu: [{ page: 'p-s' }, { page: 'shop' }], hidden: ['p-s'] });
    const site = loadSite(storage, store);
    const next = landingPlan(storage, '')?.site(site);
    expect(next?.menu).toEqual([{ page: 'shop' }]);
    expect(next?.hidden).toBeUndefined();
    expect(JSON.stringify(next?.footer)).not.toContain('p-s');
  });

  it('does not run again after undo and a reload', () => {
    const { storage, store } = usersBrowser();
    const plan = landingPlan(storage, '');
    applyAll(store, plan);
    store.save(editedSample('p-s'));
    expect(landingPlan(storage, '')).toBeUndefined();
    expect(storage.getItem(LEFTOVER_KEY)).toBe('1');
  });

  it('gives a browser of samples only, one edited, the starter and none of the samples', () => {
    const storage = memory();
    const store = new PageStore(storage);
    store.save(editedSample('p-s'));
    store.save(websiteDoc('p-w'));
    const plan = landingPlan(storage, '');
    expect([...(plan?.removed ?? [])].sort()).toEqual(['p-s', 'p-w']);
    expect(plan?.added).toEqual(starterPages());
    expect(plan?.order).toEqual(starterIds);
    expect(plan?.open).toBe('home');
    expect(plan?.notice).toBe('Removed the engine’s sample pages.');
  });

  it('keeps the user’s own page beside a sample, and opens it', () => {
    const storage = memory();
    const store = new PageStore(storage);
    store.save(sampleDoc('p-s'));
    store.save({ id: 'p-own', title: 'Mine', heuristic: { kind: 'golden' }, blocks: [{ id: 'b1', kind: 'text', text: 'Hello' }] });
    store.setCurrent('p-s');
    const plan = landingPlan(storage, '');
    expect(plan?.removed).toEqual(['p-s']);
    expect(plan?.added).toEqual([]);
    expect(plan?.open).toBe('p-own');
  });

  it('removes edited test pages too', () => {
    const storage = memory();
    seedStarter(storage, '?seed=r26');
    const store = new PageStore(storage);
    const website = store.load('test-website');
    if (website) store.save({ ...website, title: 'My copy of the website' });
    const plan = landingPlan(storage, '');
    expect([...(plan?.removed ?? [])].sort()).toEqual(testPages().map((p) => p.id).sort());
    expect(plan?.notice).toBe('Removed the test pages.');
  });

  it('keeps them in developer mode without marking the browser, and removes them once it is left', () => {
    const { storage } = usersBrowser();
    expect(landingPlan(storage, '?dev=1')).toBeUndefined();
    expect(landingPlan(storage, '')).toBeUndefined();
    expect(storage.getItem(LEFTOVER_KEY)).toBeNull();
    expect(landingPlan(storage, '?dev=0')?.removed).toEqual(['p-s']);
  });

  it('keeps them for a browser that asks for the explainer with ?sample=engine', () => {
    const { storage } = usersBrowser();
    expect(landingPlan(storage, '?sample=engine')).toBeUndefined();
    expect(landingPlan(storage, '')).toBeUndefined();
  });
});
