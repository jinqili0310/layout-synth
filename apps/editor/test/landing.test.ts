/** Moving an R26 browser to the merchant landing site (R27, docs/editor/test-pages.md). */
import { describe, expect, it } from 'vitest';
import { landingPlan, unchangedTestPages } from '../src/model/landing';
import { loadSite } from '../src/model/siteStore';
import { seedStarter, STARTER_KEY, STARTER_VERSION, starterPages } from '../src/model/starter';
import { PageStore, type KeyValueStorage } from '../src/model/storage';
import { STARTER_FIXES } from '../src/model/starterFixes';
import { testPages } from '../src/model/testPages';

function memory(): KeyValueStorage {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
}

function r26(): { storage: KeyValueStorage; store: PageStore } {
  const storage = memory();
  seedStarter(storage, '?seed=r26');
  return { storage, store: new PageStore(storage) };
}

const NEW_PAGES = ['ridge', 'gifts', 'club', 'guide', 'faq', 'shipping'];

/** Stores what a plan changes, as the editor's `replacePages` does. */
function apply(store: PageStore, plan: ReturnType<typeof landingPlan>): void {
  for (const id of plan?.removed ?? []) store.remove(id);
  for (const doc of plan?.added ?? []) store.save(doc);
}

describe('landingPlan', () => {
  it('removes the unedited test pages, keeps an edited one, and adds the missing merchant pages', () => {
    const { storage, store } = r26();
    const website = store.load('test-website');
    if (website) store.save({ ...website, title: 'My copy of the website' });
    const engine = store.load('test-engine');
    if (engine) store.save({ ...engine, blocks: engine.blocks.slice(1) });
    store.setCurrent('home');
    expect(landingPlan(storage, '?seed=r26')).toBeUndefined();
    const plan = landingPlan(storage, '');
    const unedited = testPages().map((p) => p.id).filter((id) => id !== 'test-website' && id !== 'test-engine');
    expect(plan?.removed).toEqual(unedited);
    expect(plan?.added.map((d) => d.id)).toEqual(NEW_PAGES);
    expect(plan?.added).toEqual(starterPages().filter((d) => NEW_PAGES.includes(d.id)));
    expect(plan?.open).toBe('home');
    const site = plan?.site(loadSite(storage, store));
    expect(site?.hidden).toEqual(['test-engine', 'test-website', 'home', 'ridge', 'faq', 'shipping']);
    expect(storage.getItem(STARTER_KEY)).toBe(STARTER_VERSION);
    apply(store, plan);
    expect(landingPlan(storage, '')).toBeUndefined();
  });

  it('cleans up test pages stored after the version was marked, once, keeping edited ones, not again after undo (R30)', () => {
    const { storage, store } = r26();
    for (const id of ['home', 'shop', 'about', 'contact', 'thanks']) store.remove(id);
    store.save({ id: 'p-1', title: 'Sample page', heuristic: { kind: 'golden' }, blocks: [] });
    const engine = store.load('test-engine');
    if (engine) store.save({ ...engine, theme: 'orchard' });
    storage.setItem(STARTER_KEY, STARTER_VERSION);
    const plan = landingPlan(storage, '');
    expect(plan?.removed).toEqual(testPages().map((p) => p.id).filter((id) => id !== 'test-engine'));
    expect(plan?.added.map((d) => d.id)).toEqual(starterPages().map((d) => d.id));
    const removed = (plan?.removed ?? []).flatMap((id) => store.load(id) ?? []);
    apply(store, plan);
    expect(landingPlan(storage, '')).toBeUndefined();
    for (const doc of removed) store.save(doc);
    expect(landingPlan(storage, ''), 'a reload after undo runs it again').toBeUndefined();
  });

  it('finds a stored test page unchanged only while it equals its fixture', () => {
    const { store } = r26();
    expect(unchangedTestPages(store)).toEqual(testPages().map((p) => p.id));
    const random = store.load('test-random-1-30');
    if (random) store.save({ ...random, blocks: random.blocks.slice(0, -1) });
    expect(unchangedTestPages(store)).not.toContain('test-random-1-30');
  });

  it('opens Home when the open page is removed', () => {
    const { storage, store } = r26();
    store.setCurrent('test-every-kind');
    expect(landingPlan(storage, '')?.open).toBe('home');
  });

  it('leaves a fresh landing site, an engine sample and a site without the starter alone', () => {
    const fresh = memory();
    seedStarter(fresh, '');
    expect(landingPlan(fresh, '')).toBeUndefined();
    const own = memory();
    new PageStore(own).save({ id: 'p-1', title: 'Mine', heuristic: { kind: 'golden' }, blocks: [] });
    expect(landingPlan(own, '')).toBeUndefined();
    expect(own.getItem(STARTER_KEY)).toBe(STARTER_VERSION);
    expect(landingPlan(memory(), '?sample=engine')).toBeUndefined();
  });

  it('rewrites old starter text a Look font cannot fit, keeps a user edit, and never re-adds a deleted page', () => {
    const storage = memory();
    seedStarter(storage, '');
    const store = new PageStore(storage);
    const fix = STARTER_FIXES[0];
    const home = store.load('home');
    if (!fix || !home) throw new Error('fixture');
    const old = { ...home, blocks: home.blocks.map((b) => (b.id === fix.block ? { ...b, [fix.field]: fix.from } : b)) };
    store.save(old as typeof home);
    store.remove('gifts');
    storage.setItem(STARTER_KEY, '2');
    const plan = landingPlan(storage, '');
    expect(plan?.added).toEqual([home]);
    expect(plan?.removed).toEqual(['home']);
    expect(landingPlan(storage, '')).toBeUndefined();
    const edited = { ...home, blocks: home.blocks.map((b) => (b.id === fix.block ? { ...b, [fix.field]: ['Mine'] } : b)) };
    store.save(edited as typeof home);
    storage.setItem(STARTER_KEY, '2');
    expect(landingPlan(storage, '')).toBeUndefined();
  });
});
