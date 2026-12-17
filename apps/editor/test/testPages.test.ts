/** The test pages (docs/editor/test-pages.md): the fixtures the tests use, kept off the landing site (R27). */
import { createSolver } from '@layout-synth/layout';
import { verify } from '@layout-synth/layout-verify';
import { describe, expect, it } from 'vitest';
import { blockOfKind } from '../src/model/convertBuild';
import { derivePage } from '../src/model/page';
import * as samples from '../src/model/samples';
import { LIMITS } from '../src/model/limits';
import { composePage, menuLinks } from '../src/model/site';
import { loadSite } from '../src/model/siteStore';
import { seedStarter, starterPages, starterSite } from '../src/model/starter';
import { docText, PageStore, type KeyValueStorage } from '../src/model/storage';
import { everyKindDoc, isTestPage, PALETTE_KINDS, RANDOM_TEST_PAGES, testPages } from '../src/model/testPages';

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
  it('is the merchant pages only: no test, random or engine page, and the shop pages in the menu', () => {
    const storage = memory();
    seedStarter(storage, '');
    const store = new PageStore(storage);
    const expected = starterPages();
    expect(store.index().pages.map((p) => p.id)).toEqual(expected.map((p) => p.id));
    expect(store.index().pages.some((p) => isTestPage(p.id))).toBe(false);
    for (const doc of expected) expect(storage.getItem(`layout-editor:page:${doc.id}`)).toBe(docText(doc));
    const links = menuLinks(loadSite(storage, store), store.index().pages);
    expect(links).toEqual(['Shop', 'Gifts', 'Coffee club', 'Brewing guide', 'About', 'Contact']);
  });

  it('offers the test pages to no query but ?seed=r26, which the e2e uses to build an R26 browser', () => {
    for (const search of ['?pages=all', '?w=1315&all=1', '?pages=tests']) {
      const storage = memory();
      seedStarter(storage, search);
      expect(new PageStore(storage).index().pages.some((p) => isTestPage(p.id))).toBe(false);
    }
    const storage = memory();
    seedStarter(storage, '?seed=r26');
    expect(new PageStore(storage).index().pages.map((p) => p.id)).toEqual(['home', 'shop', 'about', 'contact', 'thanks', ...testPages().map((p) => p.id)]);
  });
});
