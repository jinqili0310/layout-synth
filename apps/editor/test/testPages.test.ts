/** The test pages on the landing site (docs/editor/test-pages.md): the same fixtures the tests use, added once. */
import { createSolver } from '@layout-synth/layout';
import { verify } from '@layout-synth/layout-verify';
import { describe, expect, it } from 'vitest';
import { blockOfKind } from '../src/model/convertBuild';
import { derivePage } from '../src/model/page';
import * as samples from '../src/model/samples';
import { LIMITS } from '../src/model/limits';
import { composePage, menuLinks } from '../src/model/site';
import { loadSite } from '../src/model/siteStore';
import { addTestPages, seedStarter, starterSite } from '../src/model/starter';
import { PageStore, type KeyValueStorage } from '../src/model/storage';
import { everyKindDoc, isTestPage, missingTestPages, PALETTE_KINDS, RANDOM_TEST_PAGES, testPages } from '../src/model/testPages';

function memory(): KeyValueStorage {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
}

const byId = (id: string) => testPages().find((p) => p.id === id)?.blocks;

describe('testPages', () => {
  it('are built by the fixtures the tests call, one page per fixture, ids marked as test pages', () => {
    expect(byId('test-engine')).toEqual(samples.sampleDoc('x').blocks);
    expect(byId('test-website')).toEqual(samples.websiteDoc('x').blocks);
    const made = PALETTE_KINDS.map((kind) => blockOfKind(`n-${kind}`, kind));
    const typed = (b: { kind: string }) => b.kind === 'text' || b.kind === 'heading';
    expect(byId('test-every-kind')?.filter((b) => !typed(b))).toEqual(made.filter((b) => !typed(b)));
    expect(byId('test-every-kind')?.map((b) => b.id)).toEqual(made.map((b) => b.id));
    expect(everyKindDoc('x').blocks).toEqual(byId('test-every-kind'));
    for (const { seed, blocks } of RANDOM_TEST_PAGES) expect(byId(`test-random-${seed}-${blocks}`)).toEqual(samples.randomDoc('x', { seed, blocks }).blocks);
    expect(testPages()).toHaveLength(3 + RANDOM_TEST_PAGES.length);
    expect(testPages().every((p) => isTestPage(p.id))).toBe(true);
    expect(starterSite().pages.some((p) => isTestPage(p.id))).toBe(false);
  });

  it('cover every page fixture samples.ts exports', () => {
    const builders = Object.entries(samples).filter(([name, value]) => typeof value === 'function' && name.endsWith('Doc')).map(([name]) => name);
    expect(builders.sort()).toEqual(['randomDoc', 'sampleDoc', 'websiteDoc']);
  });

  it('lay out with no problems and verify with no violations', () => {
    for (const doc of testPages()) {
      const { page, problems } = derivePage(doc);
      expect([doc.id, problems.size]).toEqual([doc.id, 0]);
      expect([doc.id, verify(page, createSolver(page).layout()).violations]).toEqual([doc.id, []]);
    }
  }, 60_000);

  it('fit the model block limit with the starter site top and footer', () => {
    const { site, pages } = starterSite();
    const home = { id: pages[0]?.id ?? '', title: pages[0]?.title ?? '' };
    for (const doc of testPages()) expect([doc.id, composePage(doc, site, [home]).blocks.length <= LIMITS.maxBlocks]).toEqual([doc.id, true]);
    expect(Math.max(...testPages().map((doc) => composePage(doc, site, [home]).blocks.length))).toBe(LIMITS.maxBlocks);
  });
});

describe('the landing site', () => {
  it('is the starter pages and then every test page, with only the starter pages in the menu', () => {
    const storage = memory();
    seedStarter(storage, '');
    const store = new PageStore(storage);
    const expected = [...starterSite().pages, ...testPages()];
    expect(store.index().pages.map((p) => p.id)).toEqual(expected.map((p) => p.id));
    for (const doc of expected) expect(storage.getItem(`layout-editor:page:${doc.id}`)).toBe(JSON.stringify(doc));
    const links = menuLinks(loadSite(storage, store), store.index().pages);
    expect(links).toEqual(['Home', 'Shop', 'About', 'Contact', 'Thank you']);
  });

  it('adds the missing test pages to a browser that has pages, once, keeping the open page', () => {
    const storage = memory();
    const store = new PageStore(storage);
    for (const doc of starterSite().pages) store.save(doc);
    store.setCurrent('shop');
    const website = testPages().find((p) => p.id === 'test-website');
    if (website) store.save(website);
    store.setCurrent('shop');
    expect(addTestPages(storage)).toBe(testPages().length - 1);
    expect(store.index().current).toBe('shop');
    expect(missingTestPages(store.index().pages)).toEqual([]);
    expect(loadSite(storage, store).hidden?.sort()).toEqual(testPages().map((p) => p.id).filter((id) => id !== 'test-website').sort());
    expect(addTestPages(storage)).toBe(0);
    expect(seedStarter(storage, '?pages=all')).toBe(false);
    expect(store.index().pages).toHaveLength(5 + testPages().length);
  });

  it('adds them for ?pages=all to a browser with pages, and leaves it alone otherwise', () => {
    const storage = memory();
    const store = new PageStore(storage);
    for (const doc of starterSite().pages) store.save(doc);
    seedStarter(storage, '');
    expect(store.index().pages).toHaveLength(5);
    seedStarter(storage, '?pages=all');
    expect(store.index().pages.map((p) => p.id)).toEqual([...starterSite().pages, ...testPages()].map((p) => p.id));
  });
});
