/** Surfaces in the editor (SPEC 2.5 "Surfaces"): the footer's columns and Help links, cards' icons, price panels. */
import { compositeParts, partLayout, type CompositeBlock } from '@layout-synth/layout';
import { describe, expect, it } from 'vitest';
import { pageTargets } from '../src/export/targets';
import { compositeCandidate, defaultComposite } from '../src/model/compositeDoc';
import { compositeMarks } from '../src/model/compositeMarks';
import { addHelp, moveHelp, pagesOffHelp, relabelHelp, removeHelp } from '../src/model/footerLinks';
import { migrateFooter, withHelpLinks } from '../src/model/footerMigrate';
import { bottomPadding, sectionSpans } from '../src/model/sections';
import { composePage, helpEntries, newFooter, SITE_FOOTER, type Site, type SitePage } from '../src/model/site';
import { loadSite, SITE_KEY } from '../src/model/siteStore';
import { starterSite } from '../src/model/starter';
import { withStarterBrand } from '../src/model/starterBrand';
import { PageStore, type KeyValueStorage } from '../src/model/storage';
import { derivePage } from '../src/model/page';

const pages: SitePage[] = [
  { id: 'home', title: 'Home' }, { id: 'faq', title: 'FAQ' }, { id: 'ship', title: 'Shipping & returns' }, { id: 'contact', title: 'Contact' },
];
const OLD = '(c) 2026 Fernwood Coffee. 14 Mill Lane, Bridgeford. Open every day from 7 to 5. Help: FAQ, Shipping & returns, Contact us.';
const site: Site = { name: 'Harbour', top: true, footer: { text: 'Quay 1', help: [] } };

function memory(): KeyValueStorage {
  const items = new Map<string, string>();
  return { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => void items.set(k, v), removeItem: (k) => void items.delete(k) };
}

describe('footer migration', () => {
  it('turns the old starter text into exactly the new starter footer', () => {
    const starter = starterSite();
    const titles = starter.pages.map((p) => ({ id: p.id, title: p.title }));
    const migrated = migrateFooter(OLD, 'Fernwood Coffee', titles);
    expect(withStarterBrand({ name: 'Fernwood Coffee', top: true, footer: migrated }).footer).toEqual(starter.site.footer);
  });

  it('keeps a Help sentence in the text when one item names no page, and writes © for (c)', () => {
    const footer = migrateFooter('(c) Harbour. Quay 1. Help: FAQ, Opening hours.', 'Harbour', pages);
    expect(footer).toEqual({ text: 'Quay 1. Help: FAQ, Opening hours.', help: [], note: '\u00A9 Harbour' });
    expect(migrateFooter('(c) Harbour.', 'Harbour', pages).text).toBe(newFooter('Harbour').text);
  });

  it('makes a left-over Help sentence into links once its pages are there', () => {
    const early = migrateFooter(OLD, 'Fernwood Coffee', [{ id: 'contact', title: 'Contact' }]);
    expect(early.help).toEqual([]);
    const later = withHelpLinks(early, pages);
    expect(later.help).toEqual([{ page: 'faq' }, { page: 'ship' }, { page: 'contact', label: 'Contact us' }]);
    expect(later.text).toBe('14 Mill Lane, Bridgeford. Open every day from 7 to 5.');
    expect(withHelpLinks(later, pages)).toBe(later);
  });

  it('migrates a stored footer when the site loads, saves it, and leaves a migrated one as stored', () => {
    const storage = memory();
    storage.setItem(SITE_KEY, JSON.stringify({ name: 'Harbour', top: true, footer: { text: '(c) Harbour. Quay 1.' } }));
    const loaded = loadSite(storage, new PageStore(storage));
    expect(loaded.footer).toEqual({ text: 'Quay 1.', help: [], note: '\u00A9 Harbour' });
    const saved = storage.getItem(SITE_KEY);
    expect(JSON.parse(saved ?? '{}').footer).toEqual(loaded.footer);
    expect(loadSite(storage, new PageStore(storage))).toEqual(loaded);
    expect(storage.getItem(SITE_KEY)).toBe(saved);
  });
});

describe('Help links', () => {
  it('adds, moves, relabels and removes pages, one new site each', () => {
    let s = addHelp(site, pages, 'faq');
    s = addHelp(s, pages, 'contact');
    expect(addHelp(s, pages, 'faq')).toEqual(s);
    s = moveHelp(s, pages, 1, -1);
    s = relabelHelp(s, pages, 0, 'Contact us');
    expect(helpEntries(s, pages).map((e) => e.label)).toEqual(['Contact us', 'FAQ']);
    expect(pagesOffHelp(s, pages).map((p) => p.id)).toEqual(['home', 'ship']);
    expect(helpEntries(removeHelp(s, pages, 0), pages).map((e) => e.page)).toEqual(['faq']);
    expect(helpEntries(s, pages.filter((p) => p.id !== 'faq')).map((e) => e.page)).toEqual(['contact']);
  });

  it('leaves a site without a footer alone', () => {
    const bare: Site = { name: 'Harbour', top: true };
    expect(addHelp(bare, pages, 'faq')).toBe(bare);
    expect(pagesOffHelp(bare, pages)).toEqual([]);
  });

  it('shows column titles only over links, and sends footer links to their pages in Preview', () => {
    const doc = { id: 'home', title: 'Home', heuristic: { kind: 'golden' as const }, blocks: [] };
    const plain = composePage(doc, { ...site, menu: [] }, pages).blocks.find((b) => b.id === SITE_FOOTER);
    expect(plain).not.toHaveProperty('linksTitle');
    expect(plain).not.toHaveProperty('helpTitle');
    const full: Site = { ...site, menu: [{ page: 'home' }], footer: { text: 'Quay 1', help: [{ page: 'faq' }], helpTitle: 'Support' } };
    const shown = composePage(doc, full, pages);
    expect(shown.blocks.find((b) => b.id === SITE_FOOTER)).toMatchObject({ linksTitle: 'Shop', links: ['Home'], helpTitle: 'Support', help: ['FAQ'] });
    const blocks = derivePage(shown).page.blocks;
    expect(pageTargets(pages[0] as SitePage, blocks, pages, { menu: ['home'], help: ['faq'] }).links[SITE_FOOTER]).toEqual([{ page: 'home' }, { page: 'faq' }]);
  });
});

describe('page bands under a footer', () => {
  const keys = new Map([['a', 'a'], ['f', 'f']]);
  it('start the footer band at its top and leave no page padding below it', () => {
    const boxes = [{ id: 'a', y: 0, height: 100 }, { id: 'f', y: 148, height: 200, kind: 'footer' }];
    expect(bottomPadding(boxes, 40)).toBe(0);
    expect(sectionSpans(boxes, keys, 40)).toEqual([{ key: 'a', top: -40, height: 188 }, { key: 'f', top: 148, height: 200 }]);
    expect(bottomPadding([{ id: 'a', y: 0, height: 100 }], 40)).toBe(40);
  });
});

describe('card and price surfaces', () => {
  const size = 16;
  const L = 24;
  const marksOf = (block: CompositeBlock, width: number) => {
    const parts = partLayout(compositeParts(block), size, L, width);
    return compositeMarks(block, size, L, width, Math.max(...parts.map((p) => p.top + p.height)));
  };

  it('draws no icon square on a card without an icon, and the chosen icon with one', () => {
    const card = compositeCandidate(defaultComposite('c', 'card')) as CompositeBlock;
    expect(marksOf(card, 320).some((m) => m.cls.includes('lc-icon'))).toBe(false);
    const icon = marksOf({ ...card, icon: 'cup' } as CompositeBlock, 320).filter((m) => m.cls.includes('lc-icon'));
    expect(icon.map((m) => m.cls)).toEqual(['lc-icon lc-icon-cup']);
    expect(icon[0]?.left).toBe(1.5 * size);
  });

  it('keeps every price mark, the list markers included, inside the panel padding', () => {
    const price = compositeCandidate(defaultComposite('p', 'price')) as CompositeBlock;
    const pad = 1.5 * size;
    for (const m of marksOf(price, 320).filter((x) => x.cls !== 'lc-card')) {
      expect(m.left >= pad && m.left + m.width <= 320 - pad + 1e-6, `${m.cls} ${m.left} ${m.width}`).toBe(true);
    }
  });
});
