/**
 * The site: a name, and a shared top (a menu bar) and footer shown on every page and edited once. A page's
 * document never stores them: `composePage` adds them to the page the editor shows, and `splitPage` takes them
 * back out of an edited page, sending a changed name or footer text to the site. Menu links are not edited: they
 * are the titles of the site's pages, in page order, so they follow pages being added, renamed and deleted.
 */
import limitsJson from '../../../../docs/layout/data/limits.json';
import { fitsLabel } from './convertBuild';
import type { DocBlock, EditorDoc, SectionTone } from './doc';

export const SITE_TOP = 'site-top';
export const SITE_FOOTER = 'site-footer';
export type SiteBlockId = typeof SITE_TOP | typeof SITE_FOOTER;

export interface Site {
  name: string;
  /** The menu bar across the top of every page. */
  top: boolean;
  /** The footer at the bottom of every page, when there is one. */
  footer?: { text: string };
  /** Pages left out of the menu. */
  hidden?: string[];
  /** Colours of the top and footer sections, as role names. */
  tones?: Partial<Record<SiteBlockId, SectionTone>>;
}

export interface SitePage {
  id: string;
  title: string;
}

const MAX_LINKS = limitsJson.composite.kinds.menu.links[1] ?? 6;
const FOOTER_CHARS = limitsJson.composite.kinds.footer.textChars;
const NOT_LABEL = /[^\u0021-\u007E\u00A1-\u00AC\u00AE-\u00FF]+/g;
export const DEFAULT_SITE_NAME = 'My site';

/** At most how many blocks the site adds to every page (its top and footer), which count towards a page's limit. */
export function sharedBlocks(site: Site): number {
  return (site.top ? 1 : 0) + (site.footer ? 1 : 0);
}

export function isSiteId(id: string): id is SiteBlockId {
  return id === SITE_TOP || id === SITE_FOOTER;
}

export function defaultSite(name = DEFAULT_SITE_NAME): Site {
  return { name, top: false };
}

export function footerText(name: string): string {
  return `(c) ${name}`;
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

/** The menu's links: the titles of the pages not left out, in page order, at most as many as a menu bar takes. */
export function menuLinks(site: Site, pages: readonly SitePage[]): string[] {
  const hidden = new Set(site.hidden);
  return pages.filter((p) => !hidden.has(p.id)).slice(0, MAX_LINKS).map((p) => linkLabel(p.title || 'Untitled'));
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

function siteBlocks(doc: EditorDoc, site: Site, links: string[]): { top?: DocBlock; footer?: DocBlock } {
  const first = doc.blocks[0];
  const last = doc.blocks[doc.blocks.length - 1];
  return {
    top: site.top && first?.kind !== 'menu' ? { id: SITE_TOP, kind: 'menu', brand: site.name, links } : undefined,
    footer: site.footer && last?.kind !== 'footer' ? { id: SITE_FOOTER, kind: 'footer', text: site.footer.text, links } : undefined,
  };
}

/**
 * The page as the editor shows it: the site's top first and its footer last. A page that has its own menu bar
 * first (or footer last), from before it was part of a site, keeps it instead.
 */
export function composePage(doc: EditorDoc, site: Site, pages: readonly SitePage[]): EditorDoc {
  const { top, footer } = siteBlocks(doc, site, menuLinks(site, pages));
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
    if (block.id === SITE_FOOTER && block.kind === 'footer' && site.footer && block.text !== site.footer.text) out = { ...out, footer: { text: block.text } };
  }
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
