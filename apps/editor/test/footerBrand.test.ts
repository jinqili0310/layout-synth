/** The footer's branding, social links and arrangements (R45, SPEC 2.5 "Footer"). */
import { compositeParts, partLayout, type CompositeBlock } from '@layout-synth/layout';
import { describe, expect, it } from 'vitest';
import { pageTargets } from '../src/export/targets';
import { compositeCandidate } from '../src/model/compositeDoc';
import { compositeMarks } from '../src/model/compositeMarks';
import { expandNote, taglineProblem } from '../src/model/footerBrand';
import { shownSocial, socialEdits, socialHref, socialProblem } from '../src/model/footerSocial';
import { derivePage } from '../src/model/page';
import { composePage, SITE_FOOTER, siteFooterBlock, type Site, type SitePage } from '../src/model/site';
import { readSite } from '../src/model/siteStore';
import { starterSite } from '../src/model/starter';
import { hasOldStarterFooter, withStarterBrand } from '../src/model/starterBrand';

const pages: SitePage[] = [{ id: 'home', title: 'Home' }, { id: 'faq', title: 'FAQ' }];
const plain: Site = { name: 'Harbour', top: true, menu: [{ page: 'home' }], footer: { text: 'Quay 1', help: [{ page: 'faq' }], note: '\u00A9 2026 Harbour' } };
const branded: Site = {
  ...plain,
  footer: {
    text: 'Quay 1', help: [{ page: 'faq' }], note: '\u00A9 {year} {name}', mark: true, tagline: 'Fish by the harbour',
    contact: { phone: '01234 567890' },
    social: [{ kind: 'instagram', value: '@harbour' }, { kind: 'x', value: 'not a handle!' }, { kind: 'email', value: 'hi@harbour.example' }],
  },
};

describe('social links', () => {
  it('turns URLs, handles and addresses into hrefs, and rejects the rest', () => {
    expect(socialHref({ kind: 'instagram', value: '@fern' })).toBe('https://www.instagram.com/fern');
    expect(socialHref({ kind: 'youtube', value: 'https://youtube.com/@fern' })).toBe('https://youtube.com/@fern');
    expect(socialHref({ kind: 'email', value: 'hello@fern.example' })).toBe('mailto:hello@fern.example');
    expect(socialHref({ kind: 'email', value: 'mailto:hello@fern.example' })).toBe('mailto:hello@fern.example');
    expect(socialHref({ kind: 'facebook', value: 'javascript:alert(1)' })).toBeUndefined();
    expect(socialHref({ kind: 'email', value: 'hello@fern' })).toBeUndefined();
    expect(socialProblem({ kind: 'email', value: 'nope' })).toMatch(/email address/);
    expect(socialProblem({ kind: 'tiktok', value: '' })).toBeUndefined();
  });

  it('shows one valid link per platform, and edits the list one step at a time', () => {
    expect(shownSocial(branded.footer?.social).map((s) => s.kind)).toEqual(['instagram', 'email']);
    const list = socialEdits.add('tiktok')(socialEdits.add('instagram')([]));
    expect(socialEdits.add('instagram')(list)).toBe(list);
    expect(socialEdits.move(1, -1)(list).map((l) => l.kind)).toEqual(['tiktok', 'instagram']);
    expect(socialEdits.remove(0)(list).map((l) => l.kind)).toEqual(['tiktok']);
  });
});

describe('footer branding', () => {
  it('leaves an old footer block exactly as it was', () => {
    expect(siteFooterBlock(plain, pages)).toEqual({ id: SITE_FOOTER, kind: 'footer', brand: 'Harbour', text: 'Quay 1', linksTitle: 'Shop', links: ['Home'], helpTitle: 'Help', help: ['FAQ'], note: '\u00A9 2026 Harbour' });
  });

  it('adds only the set and valid brand fields, and fills in the copyright tokens', () => {
    const block = siteFooterBlock({ ...branded, footer: { ...(branded.footer ?? { text: '' }), arrangement: 'row' } }, pages);
    expect(block).toMatchObject({ mark: true, tagline: 'Fish by the harbour', contact: ['01234 567890'], social: ['instagram', 'email'], arrangement: 'row' });
    expect(block).toHaveProperty('note', expandNote('\u00A9 {year} {name}', 'Harbour'));
    expect(expandNote('\u00A9 {year} {name}', ' Harbour ', 2030)).toBe('\u00A9 2030 Harbour');
    expect(taglineProblem('x'.repeat(81))).toMatch(/80/);
  });

  it('reads back what it stores', () => {
    const stored = readSite(JSON.parse(JSON.stringify(branded)));
    expect(stored?.footer).toEqual(branded.footer);
  });

  it('draws the mark and one icon per shown social link in every arrangement, and links the icons in Preview', () => {
    for (const arrangement of ['columns', 'centred', 'row'] as const) {
      const site: Site = { ...branded, footer: { ...(branded.footer ?? { text: '' }), arrangement } };
      const footer = siteFooterBlock(site, pages);
      if (footer?.kind !== 'footer') throw new Error('no footer');
      const block = compositeCandidate(footer) as CompositeBlock;
      const parts = partLayout(compositeParts(block), 16, 24, 1104);
      const marks = compositeMarks(block, 16, 24, 1104, Math.max(...parts.map((p) => p.top + p.height)));
      expect(marks.filter((m) => m.cls.includes('lc-mark')).length, arrangement).toBe(1);
      expect(marks.filter((m) => m.cls.includes('lc-social ')).map((m) => [m.cls, m.item]), arrangement).toEqual([
        ['lc-social lc-social-instagram', expect.any(Number)],
        ['lc-social lc-social-email', expect.any(Number)],
      ]);
    }
    const blocks = derivePage(composePage({ id: 'home', title: 'Home', heuristic: { kind: 'golden' }, blocks: [] }, branded, pages)).page.blocks;
    const links = pageTargets(pages[0] as SitePage, blocks, pages, { menu: ['home'], help: ['faq'], social: ['https://www.instagram.com/harbour', 'mailto:hi@harbour.example'] }).links[SITE_FOOTER];
    expect(links).toEqual([{ page: 'home' }, { page: 'faq' }, { href: 'https://www.instagram.com/harbour', external: true }, { href: 'mailto:hi@harbour.example' }]);
  });
});

describe('the starter footer', () => {
  const old: Site = { name: 'Fernwood Coffee', top: true, footer: { text: '14 Mill Lane, Bridgeford. Open every day from 7 to 5.', help: [{ page: 'faq' }, { page: 'shipping' }, { page: 'contact', label: 'Contact us' }], note: '\u00A9 2026 Fernwood Coffee' } };

  it('gives an unedited old starter footer its branding, and leaves an edited one alone', () => {
    expect(withStarterBrand(old).footer).toEqual(starterSite().site.footer);
    const edited: Site = { ...old, footer: { ...(old.footer ?? { text: '' }), text: 'Mill Lane' } };
    expect(withStarterBrand(edited)).toBe(edited);
    expect(hasOldStarterFooter({ ...old, name: 'My shop' })).toBe(false);
    const fresh = starterSite().site;
    expect(withStarterBrand(fresh)).toBe(fresh);
  });
});
