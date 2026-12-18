/**
 * The arrangements of the top and the bottom of every page (R59; docs/editor/site.md): the menu bar's (navbar.ts)
 * and the footer's (SPEC 2.5). The Site panel's choosers and "Try another layout" set the same site value: the
 * picker's options are the composed page with the site block in each arrangement, and splitting an edited page
 * (site.ts) gives a changed arrangement back to the site.
 */
import type { DocBlock, EditorDoc } from './doc';
import { FOOTER_ARRANGEMENTS, type FooterArrangement } from './footerBrand';
import { isNavbar, NAVBAR_CHOICES, NAVBAR_NAMES, withNavbar, type ChoiceName, type NavbarChoice } from './navbar';
import type { Site, SiteFooter } from './site';
import type { LayoutOption } from './variants';

const TOP_ID = 'site-top';
const FOOTER_ID = 'site-footer';

export const ARRANGEMENT_NAMES: Readonly<Record<FooterArrangement, ChoiceName>> = {
  columns: { name: 'Columns', note: 'Brand, contact and social left, links in columns' },
  centred: { name: 'Centred', note: 'Everything on one centre line' },
  row: { name: 'One row', note: 'Brand, links and social in a single row' },
};

/** The site with this footer arrangement; `columns`, the default, is not stored. */
export function withFooterArrangement(site: Site, arrangement: FooterArrangement): Site {
  if (!site.footer) return site;
  const footer: SiteFooter = { ...site.footer, arrangement };
  if (arrangement === 'columns') delete footer.arrangement;
  return { ...site, footer };
}

function withBlock(doc: EditorDoc, block: DocBlock): EditorDoc {
  return { ...doc, blocks: doc.blocks.map((b) => (b.id === block.id ? block : b)) };
}

/** The site block in another arrangement; the default one (inline, columns) is not stored. */
function arranged(block: DocBlock, arrangement: string): DocBlock {
  if (block.kind === 'menu') {
    const { arrangement: _old, ...rest } = block;
    return isNavbar(arrangement) ? { ...rest, arrangement } : rest;
  }
  if (block.kind === 'footer') {
    const { arrangement: _old, ...rest } = block;
    const next = FOOTER_ARRANGEMENTS.find((a) => a === arrangement && a !== 'columns');
    return next ? { ...rest, arrangement: next } : rest;
  }
  return block;
}

function options<A extends string>(doc: EditorDoc, block: DocBlock, choices: readonly A[], current: A, names: Readonly<Record<A, ChoiceName>>): LayoutOption[] {
  const first: LayoutOption = { key: 'current', doc, arrangement: current, label: names[current].name };
  const others = choices.filter((c) => c !== current).map((c): LayoutOption => ({ key: `arrangement:${c}`, arrangement: c, label: names[c].name, doc: withBlock(doc, arranged(block, c)) }));
  return [first, ...others];
}

/** The options for the top or the bottom of every page, or undefined for any other section. */
export function arrangementOptions(doc: EditorDoc, key: string): LayoutOption[] | undefined {
  const block = doc.blocks.find((b) => b.id === key);
  if (key === TOP_ID && block?.kind === 'menu') return options<NavbarChoice>(doc, block, NAVBAR_CHOICES, block.arrangement ?? 'inline', NAVBAR_NAMES);
  if (key === FOOTER_ID && block?.kind === 'footer') return options<FooterArrangement>(doc, block, FOOTER_ARRANGEMENTS, block.arrangement ?? 'columns', ARRANGEMENT_NAMES);
  return undefined;
}

/** The site with the arrangements an edited composed page shows; the same site when they did not change. */
export function arrangementsAfter(next: EditorDoc, site: Site): Site {
  let out = site;
  const top = next.blocks.find((b) => b.id === TOP_ID);
  if (top?.kind === 'menu' && top.arrangement !== site.navbar) out = withNavbar(out, top.arrangement ?? 'inline');
  const footer = next.blocks.find((b) => b.id === FOOTER_ID);
  const stored = site.footer?.arrangement ?? 'columns';
  if (footer?.kind === 'footer' && site.footer && (footer.arrangement ?? 'columns') !== stored) out = withFooterArrangement(out, footer.arrangement ?? 'columns');
  return out;
}
