/** The starter site (docs/editor/starter.md): valid pages, laid out with no violations, seeded once into empty storage. */
import { createSolver, evaluateLayout, validatePage } from '@layout-synth/layout';
import { verify } from '@layout-synth/layout-verify';
import { describe, expect, it } from 'vitest';
import { derivePage } from '../src/model/page';
import { composePage } from '../src/model/site';
import { loadSite } from '../src/model/siteStore';
import { seedStarter, starterSite, STARTER_HOME } from '../src/model/starter';
import { PageStore, type KeyValueStorage } from '../src/model/storage';
import { PACKS } from '../src/theme/packs';
import { parsePictureSrc, SUBJECT_SCENES } from '../src/theme/pictures';

function memory(): KeyValueStorage {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
}

describe('starterSite', () => {
  const { site, pages } = starterSite();
  const summaries = pages.map((p) => ({ id: p.id, title: p.title }));

  it('has a shop\'s pages with a menu, a footer and no problems, and verifies with no violations', () => {
    expect(pages.map((p) => p.title)).toEqual(['Home', 'Shop', 'Ridge single origin', 'Gifts', 'Coffee club', 'Brewing guide', 'About', 'Contact', 'FAQ', 'Shipping & returns', 'Thank you']);
    for (const doc of pages) {
      const { page, problems } = derivePage(composePage(doc, site, summaries));
      expect([doc.id, [...problems]]).toEqual([doc.id, []]);
      expect(() => validatePage(page)).not.toThrow();
      const solver = createSolver(page);
      expect(verify(page, solver.layout()).violations).toEqual([]);
    }
  });

  it('draws every pair it puts beside each other side by side at 1440 and 820 px (G3)', () => {
    const stacked: string[] = [];
    let pairs = 0;
    for (const doc of pages) {
      const { page } = derivePage(composePage(doc, site, summaries));
      const layout = createSolver(page).layout();
      for (const w of [1440, 820]) {
        const rowOf = new Map<string, number>();
        evaluateLayout(layout, w).rows.forEach((row, i) => row.boxes.forEach((b) => rowOf.set(b.block, i)));
        page.blocks.forEach((block, i) => {
          const before = page.blocks[i - 1];
          if (!('beside' in block) || block.beside !== true || !before) return;
          pairs++;
          if (rowOf.get(before.id) !== rowOf.get(block.id)) stacked.push(`${w} ${before.id} + ${block.id}`);
        });
      }
    }
    expect(stacked).toEqual([]);
    expect(pairs).toBeGreaterThan(60);
  });

  it('verifies with no violations in every Look\'s fonts (G4)', () => {
    for (const pack of PACKS) {
      for (const doc of pages) {
        const { page } = derivePage(composePage({ ...doc, theme: pack.id }, site, summaries));
        expect(verify(page, createSolver(page).layout()).violations, `${pack.id} ${doc.id}`).toEqual([]);
      }
    }
  }, 60_000);

  it('is the same on every call, and draws its pictures from the subject scenes', () => {
    expect(starterSite()).toEqual(starterSite());
    const srcs = pages.flatMap((p) => p.blocks.flatMap((b) => (b.kind === 'image' ? [b.src] : [])));
    expect(srcs.length).toBeGreaterThanOrEqual(8);
    for (const src of srcs) expect(SUBJECT_SCENES).toContain(parsePictureSrc(src)?.scene);
    expect(new Set(srcs).size).toBe(srcs.length);
  });
});

describe('seedStarter', () => {
  it('fills empty storage once, with Home open, and never overwrites a site or pages', () => {
    const storage = memory();
    expect(seedStarter(storage, '')).toBe(true);
    const store = new PageStore(storage);
    expect(store.index().pages.map((p) => p.id)).toEqual(starterSite().pages.map((p) => p.id));
    expect(store.index().current).toBe(STARTER_HOME);
    expect(loadSite(storage, store)).toEqual(starterSite().site);
    expect(seedStarter(storage, '')).toBe(false);
    store.remove(STARTER_HOME);
    expect(seedStarter(storage, '')).toBe(false);
  });

  it('leaves the storage empty for ?sample=engine', () => {
    const storage = memory();
    expect(seedStarter(storage, '?w=1315&sample=engine')).toBe(false);
    expect(new PageStore(storage).index().pages).toEqual([]);
  });
});
