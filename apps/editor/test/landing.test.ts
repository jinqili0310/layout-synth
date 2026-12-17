/** Moving an R26 browser to the merchant landing site (R27, docs/editor/test-pages.md). */
import { describe, expect, it } from 'vitest';
import { landingPlan, unchangedTestPages } from '../src/model/landing';
import { loadSite, SITE_KEY } from '../src/model/siteStore';
import { seedStarter, STARTER_KEY, STARTER_VERSION, starterPages, starterSite } from '../src/model/starter';
import { sampleDoc, websiteDoc } from '../src/model/samples';
import { PageStore, type KeyValueStorage } from '../src/model/storage';
import { START_SECTION } from '../src/model/sections';
import { OLD_HOME_OPENING, STARTER_FIXES } from '../src/model/starterFixes';
import { HOME_HERO } from '../src/model/starterPages';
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
  it('removes the unedited test pages, keeps an edited one in developer mode, and adds the missing merchant pages', () => {
    const { storage, store } = r26();
    const website = store.load('test-website');
    if (website) store.save({ ...website, title: 'My copy of the website' });
    const engine = store.load('test-engine');
    if (engine) store.save({ ...engine, blocks: engine.blocks.slice(1) });
    store.setCurrent('home');
    expect(landingPlan(storage, '?seed=r26')).toBeUndefined();
    const plan = landingPlan(storage, '?dev=1');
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

  it('cleans up test pages stored after the version was marked, once, keeping edited ones in developer mode, not again after undo (R30)', () => {
    const { storage, store } = r26();
    for (const id of ['home', 'shop', 'about', 'contact', 'thanks']) store.remove(id);
    store.save({ id: 'p-1', title: 'Sample page', heuristic: { kind: 'golden' }, blocks: [] });
    const engine = store.load('test-engine');
    if (engine) store.save({ ...engine, theme: 'orchard' });
    storage.setItem(STARTER_KEY, STARTER_VERSION);
    const plan = landingPlan(storage, '?dev=1');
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

  it('gives a starter-3 Home the G3 hero with the cup beside it, moves its tone, and keeps an edited opening', () => {
    const storage = memory();
    seedStarter(storage, '');
    const store = new PageStore(storage);
    const home = store.load('home');
    if (!home) throw new Error('fixture');
    const { [START_SECTION]: tone, ...tones } = home.tones ?? {};
    const old = { ...home, blocks: [...OLD_HOME_OPENING, ...home.blocks.slice(HOME_HERO.length)], tones: { 'home-hero': tone ?? 'soft', ...tones } };
    store.save(old);
    storage.setItem(STARTER_KEY, '3');
    const plan = landingPlan(storage, '');
    expect(plan?.removed).toEqual(['home']);
    expect(plan?.added).toEqual([home]);
    apply(store, plan);
    expect(store.load('home')).toEqual(home);
    const edited = { ...old, blocks: old.blocks.map((b) => (b.id === 'home-intro' ? { ...b, text: 'Our own words' } : b)) };
    store.save(edited);
    storage.setItem(STARTER_KEY, '3');
    expect(landingPlan(storage, '')).toBeUndefined();
    const ridge = store.load('ridge');
    if (!ridge) throw new Error('fixture');
    store.save({ ...ridge, blocks: ridge.blocks.map((b) => (b.id.startsWith('ridge-review-') ? { ...b, span: undefined } : b)) });
    storage.setItem(STARTER_KEY, '3');
    expect(landingPlan(storage, '')?.added).toEqual([ridge]);
  });
});

describe('landingPlan for the starter footer branding (R45)', () => {
  const OLD_FOOTER = { text: '14 Mill Lane, Bridgeford. Open every day from 7 to 5.', help: [{ page: 'faq' }, { page: 'shipping' }, { page: 'contact', label: 'Contact us' }], note: '\u00A9 2026 Fernwood Coffee' };

  function starter4(footer: object): { storage: KeyValueStorage; store: PageStore } {
    const storage = memory();
    seedStarter(storage, '');
    const store = new PageStore(storage);
    storage.setItem(SITE_KEY, JSON.stringify({ ...loadSite(storage, store), footer }));
    storage.setItem(STARTER_KEY, '4');
    return { storage, store };
  }

  it('brands an unedited starter-4 footer with a site-only plan, and leaves an edited one alone', () => {
    const { storage, store } = starter4(OLD_FOOTER);
    const plan = landingPlan(storage, '');
    expect(plan?.added).toEqual([]);
    expect(plan?.removed).toEqual([]);
    const site = loadSite(storage, store);
    expect(plan?.site(site)).toEqual({ ...site, footer: starterSite().site.footer });
    expect(landingPlan(storage, '')).toBeUndefined();
    const edited = starter4({ ...OLD_FOOTER, text: 'Our own address' });
    expect(landingPlan(edited.storage, '')).toBeUndefined();
  });

  it('brands an R26 footer, whose FAQ and Shipping links come with the pages the plan adds', () => {
    const { storage, store } = r26();
    const plan = landingPlan(storage, '');
    expect(plan?.site(loadSite(storage, store)).footer).toEqual(starterSite().site.footer);
  });
});

/** What a browser that opened the engine explainer before the starter has (R37): one unedited "Sample page". */
function sampleBrowser(): { storage: KeyValueStorage; store: PageStore } {
  const storage = memory();
  const store = new PageStore(storage);
  store.save(sampleDoc('pmxox74go1sa0z'));
  return { storage, store };
}

/** Stores a plan as `replacePages` does, with its page order. */
function applyAll(store: PageStore, plan: ReturnType<typeof landingPlan>): void {
  apply(store, plan);
  if (plan?.order) store.setOrder(plan.order);
  if (plan?.switchTo) store.setCurrent(plan.open);
}

describe('landingPlan for engine samples (R37)', () => {
  const starterIds = starterPages().map((d) => d.id);

  it('replaces a lone unedited sample page with the starter site, Home first and open', () => {
    const { storage, store } = sampleBrowser();
    const plan = landingPlan(storage, '');
    expect(plan?.removed).toEqual(['pmxox74go1sa0z']);
    expect(plan?.added).toEqual(starterPages());
    expect(plan?.open).toBe('home');
    expect(plan?.switchTo).toBe(true);
    expect(plan?.site(loadSite(storage, store))).toEqual(starterSite().site);
    applyAll(store, plan);
    expect(store.index().pages.map((p) => p.id)).toEqual(starterIds);
    expect(store.index().current).toBe('home');
  });

  it('runs in a browser the current starter version already marked', () => {
    const { storage } = sampleBrowser();
    storage.setItem(STARTER_KEY, STARTER_VERSION);
    storage.setItem('layout-editor:test-cleanup', '1');
    expect(landingPlan(storage, '')?.removed).toEqual(['pmxox74go1sa0z']);
  });

  it('in developer mode, keeps an edited sample as an ordinary page after the starter, and removes an unedited website sample', () => {
    const { storage, store } = sampleBrowser();
    const sample = store.load('pmxox74go1sa0z');
    if (!sample) throw new Error('fixture');
    store.save({ ...sample, blocks: sample.blocks.slice(0, -2) });
    store.save(websiteDoc('pweb'));
    store.setCurrent('pmxox74go1sa0z');
    const plan = landingPlan(storage, '?dev=1');
    expect(plan?.removed).toEqual(['pweb']);
    expect(plan?.order).toEqual([...starterIds, 'pmxox74go1sa0z']);
    expect(plan?.open).toBe('home');
    applyAll(store, plan);
    expect(store.index().pages.map((p) => p.id)).toEqual([...starterIds, 'pmxox74go1sa0z']);
  });

  it('in developer mode, leaves a browser with a page of the user’s own alone, even beside a sample', () => {
    const { storage, store } = sampleBrowser();
    store.save({ id: 'p-own', title: 'Mine', heuristic: { kind: 'golden' }, blocks: [{ id: 'b1', kind: 'text', text: 'Hello' }] });
    expect(landingPlan(storage, '?dev=1')).toBeUndefined();
  });

  it('does not run again after undo and a reload', () => {
    const { storage, store } = sampleBrowser();
    const before = store.load('pmxox74go1sa0z');
    const plan = landingPlan(storage, '');
    expect(plan?.removed).toEqual(['pmxox74go1sa0z']);
    applyAll(store, plan);
    for (const id of starterIds) store.remove(id);
    if (before) store.save(before);
    expect(landingPlan(storage, '')).toBeUndefined();
    expect(seedStarter(storage, '')).toBe(false);
  });

  it('keeps the explainer for a browser that asks for it with ?sample=engine', () => {
    const { storage } = sampleBrowser();
    expect(landingPlan(storage, '?sample=engine')).toBeUndefined();
    expect(landingPlan(storage, '')).toBeUndefined();
  });
});
