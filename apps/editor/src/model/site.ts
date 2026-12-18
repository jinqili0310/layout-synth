/**
 * The site: a name, and a shared top (a menu bar) and footer shown on every page and edited once. A page's
 * document never stores them: `composePage` adds them to the page the editor shows, and `splitPage` takes them
 * back out of an edited page, sending a changed name or footer text to the site. Until the merchant edits the menu,
 * its links are the titles of the site's pages, in page order, so they follow pages being added, renamed and
 * deleted; the first edit (model/menu.ts) turns them into the site's own list, `menu`.
 */
import limitsJson from '../../../../docs/layout/data/limits.json';
import type { BackToTop } from './backToTop';
import { fitsLabel } from './labelFit';
import { brandFields, expandNote, NOTE_TOKENS, type FooterBrand } from './footerBrand';
import type { DocBlock, EditorDoc, SectionTone } from './doc';
import { menuLogo, type SiteLogo } from './logo';
import type { Navbar } from './navbar';
import { arrangementsAfter } from './siteArrangements';
import { isWebLink, webTitle, type SiteLink } from './webLinks';

export const SITE_TOP = 'site-top';
export const SITE_FOOTER = 'site-footer';
export type SiteBlockId = typeof SITE_TOP | typeof SITE_FOOTER;

export interface Site {
  name: string;
  /** The menu bar across the top of every page. */
  top: boolean;
  /** The footer at the bottom of every page, when there is one. */
  footer?: SiteFooter;
  /** Pages left out of the menu, while it follows the pages (no `menu`). */
  hidden?: string[];
  /** The menu's links in order, once the merchant has edited it; a link to a deleted page is not shown. */
  menu?: SiteLink[];
  /** How the menu bar places its name and links (model/navbar.ts); absent is the original bar. */
  navbar?: Navbar;
  /** The site's logo (model/logo.ts); absent means the name's initial, and no mark in the menu bar. */
  logo?: SiteLogo;
  /** Colours of the top and footer sections, as role names. */
  tones?: Partial<Record<SiteBlockId, SectionTone>>;
  /** The "Back to top" button of every page (model/backToTop.ts); absent means off. */
  backToTop?: BackToTop;
}

/**
 * The footer (SPEC 2.5 `footer`): the site's name over `text` (its address and hours), a column of the menu's links
 * under `linksTitle`, a column of `help` links under `helpTitle`, and `note` (the copyright line) under a divider;
 * its branding, social links and arrangement are footerBrand.ts's.
 */
export interface SiteFooter extends FooterBrand {
  text: string;
  /** The Help column's links, pages only; absent in a footer saved before it had columns (siteStore.ts migrates it). */
  help?: MenuLink[];
  note?: string;
  linksTitle?: string;
  helpTitle?: string;
}

/** A menu link: a page, and the label shown instead of its title. */
export interface MenuLink {
  page: string;
  label?: string;
}

/**
 * A link as the menu shows it: the label in use, and the merchant's own label when there is one. A web link has its
 * address in `url` and no page (`page` is '').
 */
export interface MenuEntry {
  page: string;
  label: string;
  custom?: string;
  url?: string;
}

export interface SitePage {
  id: string;
  title: string;
}

/** At most how many links a menu bar takes (SPEC 2.5). */
export const MAX_LINKS = limitsJson.composite.kinds.menu.links[1] ?? 6;
const LABEL_CHARS = limitsJson.composite.labelChars;
const FOOTER_CHARS = limitsJson.composite.kinds.footer.textChars;
const NOTE_CHARS = limitsJson.composite.kinds.footer.noteChars;
export const DEFAULT_LINKS_TITLE = 'Shop';
export const DEFAULT_HELP_TITLE = 'Help';
const NOT_LABEL = /[^\u0021-\u007E\u00A1-\u00AC\u00AE-\u00FF]+/g;
export const DEFAULT_SITE_NAME = 'My site';

/** At most how many blocks the site adds to every page (its top and footer), which count towards a page's limit. */
export function sharedBlocks(site: Site): number {
  return (site.top ? 1 : 0) + (site.footer ? 1 : 0);
}

export function isSiteId(id: string): id is SiteBlockId {
  return id === SITE_TOP || id === SITE_FOOTER;
}

/** A new site (R60): the menu bar at the top and a footer at the bottom of every page, the footer inverse as the starter's. */
export function defaultSite(name = DEFAULT_SITE_NAME): Site {
  return { name, top: true, footer: newFooter(name), tones: { [SITE_FOOTER]: 'inverse' } };
}

/** A new footer: a line of info text to replace, a copyright line that follows the name and year, and no Help links yet. */
export function newFooter(name: string): SiteFooter {
  return { text: `About ${name}: where to find us and when we are open.`, help: [], note: NOTE_TOKENS };
}

const CONNECTOR = /^(&|and|or|of|the|a|to|for|-)$/i;

/**
 * A page title as a menu label: its words, dropped from the end until it fits in every Look font (SPEC 2.5) and
 * does not end on a connector such as "&"; "Page" when none is left.
 */
export function linkLabel(title: string): string {
  const words = title.replace(NOT_LABEL, ' ').trim().split(/ +/).filter(Boolean);
  while (words.length > 0) {
    if (CONNECTOR.test(words[words.length - 1] ?? '')) {
      words.pop();
      continue;
    }
    const label = words.join(' ');
    if (fitsLabel(label)) return label;
    words.pop();
  }
  return 'Page';
}

/** Why a label can't be a menu label (the solver's rules, SPEC 2.5); undefined when it can. */
export function labelProblem(label: string): string | undefined {
  const words = label.replace(NOT_LABEL, ' ').trim().split(/ +/).filter(Boolean).join(' ');
  if (words.length === 0) return 'Write a label, or leave it empty to use the page title.';
  if (words.length > LABEL_CHARS) return `A label is too long: at most ${LABEL_CHARS} characters.`;
  return fitsLabel(words) ? undefined : 'A label is too wide: labels may be at most 9 em wide.';
}

function shownLabel(label: string | undefined, title: string): string {
  const custom = label?.replace(NOT_LABEL, ' ').trim().split(/ +/).filter(Boolean).join(' ');
  return custom && labelProblem(custom) === undefined ? custom : linkLabel(title || 'Untitled');
}

/**
 * Links as shown: those to deleted pages dropped, at most `MAX_LINKS`, each with the label in use. A web link is
 * kept whatever its address, which the editor flags until it is valid.
 */
function entriesOf(links: readonly SiteLink[], pages: readonly SitePage[]): MenuEntry[] {
  const titles = new Map(pages.map((p) => [p.id, p.title]));
  return links.filter((l) => isWebLink(l) || titles.has(l.page)).slice(0, MAX_LINKS).map((link) => {
    if (isWebLink(link)) return { page: '', label: shownLabel(link.label, webTitle(link.url)), custom: link.label, url: link.url };
    const entry: MenuEntry = { page: link.page, label: shownLabel(link.label, titles.get(link.page) ?? '') };
    if (link.label !== undefined) entry.custom = link.label;
    return entry;
  });
}

/**
 * The menu's links: the site's own list without links to deleted pages, or, before it has one, the pages not
 * left out, in page order; at most as many as a menu bar takes.
 */
export function menuEntries(site: Site, pages: readonly SitePage[]): MenuEntry[] {
  const hidden = new Set(site.hidden);
  return entriesOf(site.menu ?? pages.filter((p) => !hidden.has(p.id)).map((p) => ({ page: p.id })), pages);
}

/** The footer's Help links, as menuEntries shows the menu's (model/footerLinks.ts edits them). */
export function helpEntries(site: Site, pages: readonly SitePage[]): MenuEntry[] {
  return entriesOf(site.footer?.help ?? [], pages);
}

/** The labels of the menu's links. */
export function menuLinks(site: Site, pages: readonly SitePage[]): string[] {
  return menuEntries(site, pages).map((e) => e.label);
}

/** A site name that a menu bar's brand can hold; undefined when it can't. */
export function cleanName(name: string): string | undefined {
  const words = name.replace(NOT_LABEL, ' ').trim().split(/ +/).filter(Boolean).join(' ');
  return words.length > 0 && fitsLabel(words) ? words : undefined;
}

export function cleanFooter(text: string): string | undefined {
  const words = text.replace(NOT_LABEL, ' ').trim().split(/ +/).filter(Boolean).join(' ');
  return words.length > 0 && words.length <= FOOTER_CHARS ? words : undefined;
}

/** A copyright line the footer can hold; undefined when it can't. */
export function cleanNote(text: string): string | undefined {
  const words = text.replace(NOT_LABEL, ' ').trim().split(/ +/).filter(Boolean).join(' ');
  return words.length > 0 && words.length <= NOTE_CHARS ? words : undefined;
}

/** A column title as the footer shows it: the merchant's, when it is a valid label, else the default. */
function columnTitle(title: string | undefined, fallback: string): string {
  return title !== undefined && labelProblem(title) === undefined ? title.trim() : fallback;
}

/** The site's footer as a footer block (SPEC 2.5): a column title only over links, and the note when it is valid. */
function footerBlock(footer: SiteFooter, site: Site, links: string[], help: string[]): DocBlock {
  const brand = cleanName(site.name);
  const note = footer.note === undefined ? undefined : cleanNote(expandNote(footer.note, site.name));
  const { mark, tagline, contact, social, arrangement } = brandFields(footer);
  return {
    id: SITE_FOOTER, kind: 'footer',
    ...(mark && brand ? { mark } : {}),
    ...(brand ? { brand } : {}),
    ...(tagline ? { tagline } : {}),
    text: footer.text,
    ...(contact ? { contact } : {}),
    ...(links.length > 0 ? { linksTitle: columnTitle(footer.linksTitle, DEFAULT_LINKS_TITLE) } : {}),
    links,
    ...(help.length > 0 ? { helpTitle: columnTitle(footer.helpTitle, DEFAULT_HELP_TITLE), help } : {}),
    ...(social ? { social } : {}),
    ...(note ? { note } : {}),
    ...(arrangement ? { arrangement } : {}),
  };
}

/** The site's footer block, as every page shows it; undefined when the site has no footer. */
export function siteFooterBlock(site: Site, pages: readonly SitePage[]): DocBlock | undefined {
  return site.footer && footerBlock(site.footer, site, menuLinks(site, pages), helpEntries(site, pages).map((e) => e.label));
}

/** The site's menu bar block, as every page shows it, in the site's arrangement. */
export function siteTopBlock(site: Site, pages: readonly SitePage[]): DocBlock {
  const logo = menuLogo(site.logo);
  return { id: SITE_TOP, kind: 'menu', brand: site.name, links: menuLinks(site, pages), ...(site.navbar ? { arrangement: site.navbar } : {}), ...(logo ? { logo } : {}) };
}

function siteBlocks(doc: EditorDoc, site: Site, pages: readonly SitePage[]): { top?: DocBlock; footer?: DocBlock } {
  const first = doc.blocks[0];
  const last = doc.blocks[doc.blocks.length - 1];
  return {
    top: site.top && first?.kind !== 'menu' ? siteTopBlock(site, pages) : undefined,
    footer: last?.kind !== 'footer' ? siteFooterBlock(site, pages) : undefined,
  };
}

/**
 * The page as the editor shows it: the site's top first and its footer last. A page that has its own menu bar
 * first (or footer last), from before it was part of a site, keeps it instead.
 */
export function composePage(doc: EditorDoc, site: Site, pages: readonly SitePage[]): EditorDoc {
  const { top, footer } = siteBlocks(doc, site, pages);
  if (!top && !footer) return doc;
  const blocks = [...(top ? [top] : []), ...doc.blocks, ...(footer ? [footer] : [])];
  const siteTones = Object.fromEntries(Object.entries(site.tones ?? {}).filter(([key]) => (key === SITE_TOP ? top : footer)));
  const tones = { ...doc.tones, ...siteTones };
  const composed: EditorDoc = { ...doc, blocks };
  if (Object.keys(tones).length > 0) composed.tones = tones;
  return composed;
}

function siteAfter(next: EditorDoc, site: Site): Site {
  let out = site;
  for (const block of next.blocks) {
    if (block.id === SITE_TOP && block.kind === 'menu' && block.brand !== site.name) out = { ...out, name: block.brand };
    if (block.id === SITE_FOOTER && block.kind === 'footer' && site.footer && block.text !== site.footer.text) out = { ...out, footer: { ...site.footer, text: block.text } };
  }
  out = arrangementsAfter(next, out);
  const tones: Partial<Record<SiteBlockId, SectionTone>> = {};
  for (const id of [SITE_TOP, SITE_FOOTER] as const) {
    const shown = next.blocks.some((b) => b.id === id);
    const tone = shown ? next.tones?.[id] : site.tones?.[id];
    if (tone && tone !== 'background') tones[id] = tone;
  }
  const same = JSON.stringify(tones) === JSON.stringify(site.tones ?? {});
  if (same) return out;
  const withTones: Site = { ...out, tones };
  if (Object.keys(tones).length === 0) delete withTones.tones;
  return withTones;
}

function samePage(a: EditorDoc, b: EditorDoc): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (key === 'blocks' || key === 'tones') continue;
    if (a[key as keyof EditorDoc] !== b[key as keyof EditorDoc]) return false;
  }
  if (a.blocks.length !== b.blocks.length || a.blocks.some((block, i) => block !== b.blocks[i])) return false;
  return JSON.stringify(a.tones ?? {}) === JSON.stringify(b.tones ?? {});
}

/**
 * An edited composed page split back into the page document and the site. Site blocks are taken out wherever
 * an edit left them (they always show first and last); their brand and footer text go to the site, and their
 * links are not kept. `page` is returned unchanged when the edit only touched the site.
 */
export function splitPage(next: EditorDoc, page: EditorDoc, site: Site): { page: EditorDoc; site: Site } {
  const blocks = next.blocks.filter((b) => !isSiteId(b.id));
  const tones = Object.fromEntries(Object.entries(next.tones ?? {}).filter(([key]) => !isSiteId(key)));
  const split: EditorDoc = { ...next, blocks };
  if (Object.keys(tones).length > 0) split.tones = tones;
  else delete split.tones;
  return { page: samePage(split, page) ? page : split, site: siteAfter(next, site) };
}
