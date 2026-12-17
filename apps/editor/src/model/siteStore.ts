/**
 * The site in localStorage, under its own key next to the pages. A browser that has pages but no site yet (saved
 * before sites existed) gets one: its name is the first saved menu bar's brand, and nothing is added to its
 * pages until the user turns the shared top or footer on, so no saved page changes. A footer saved before it had
 * columns is migrated when the site loads (footerMigrate.ts), and stored at once.
 */
import { isSectionColour } from '../theme/packs';
import { readBackToTop } from './backToTop';
import { readLogo } from './logo';
import { readNavbar } from './navbar';
import { readBrandField } from './footerBrand';
import { migrateFooter } from './footerMigrate';
import { DEFAULT_SITE_NAME, defaultSite, SITE_FOOTER, SITE_TOP, type MenuLink, type Site, type SiteBlockId, type SiteFooter } from './site';
import type { KeyValueStorage, PageStore } from './storage';
import type { SiteLink } from './webLinks';
import type { SectionTone } from './doc';

export const SITE_KEY = 'layout-editor:site';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readTones(value: unknown): Partial<Record<SiteBlockId, SectionTone>> | undefined {
  if (!isRecord(value)) return undefined;
  const tones: Partial<Record<SiteBlockId, SectionTone>> = {};
  for (const id of [SITE_TOP, SITE_FOOTER] as const) {
    const tone = value[id];
    if (isSectionColour(tone) && tone !== 'background') tones[id] = tone;
  }
  return Object.keys(tones).length > 0 ? tones : undefined;
}

function readMenu(value: readonly unknown[]): MenuLink[] {
  return value.flatMap((link): MenuLink[] => {
    if (!isRecord(link) || typeof link.page !== 'string') return [];
    return [typeof link.label === 'string' ? { page: link.page, label: link.label } : { page: link.page }];
  });
}

/** The menu's links: pages, and web links (webLinks.ts) with their address and label. */
function readSiteMenu(value: readonly unknown[]): SiteLink[] {
  return value.flatMap((link, i): SiteLink[] => {
    if (isRecord(link) && typeof link.url === 'string') return [{ url: link.url, label: typeof link.label === 'string' ? link.label : '' }];
    return readMenu(value.slice(i, i + 1));
  });
}

const FOOTER_WORDS = ['note', 'linksTitle', 'helpTitle'] as const;

/** A stored footer, its fields in the order they were stored, so a reload stores the same JSON. */
function readFooter(value: Record<string, unknown>): SiteFooter | undefined {
  if (typeof value.text !== 'string') return undefined;
  const footer: SiteFooter = { text: value.text };
  for (const key of Object.keys(value)) {
    const field = value[key];
    if (key === 'help' && Array.isArray(field)) footer.help = readMenu(field);
    const words = FOOTER_WORDS.find((k) => k === key);
    if (words && typeof field === 'string') footer[words] = field;
    Object.assign(footer, readBrandField(key, field));
  }
  return footer;
}

/** A stored site, or undefined when the value does not have a site's shape. */
export function readSite(value: unknown): Site | undefined {
  if (!isRecord(value) || typeof value.name !== 'string' || typeof value.top !== 'boolean') return undefined;
  const site: Site = { name: value.name, top: value.top };
  const footer = isRecord(value.footer) ? readFooter(value.footer) : undefined;
  if (footer) site.footer = footer;
  if (Array.isArray(value.hidden)) {
    const hidden = value.hidden.filter((id): id is string => typeof id === 'string');
    if (hidden.length > 0) site.hidden = hidden;
  }
  const tones = readTones(value.tones);
  if (tones) site.tones = tones;
  const navbar = readNavbar(value.navbar);
  if (navbar) site.navbar = navbar;
  const logo = readLogo(value.logo);
  if (logo) site.logo = logo;
  const backToTop = readBackToTop(value.backToTop);
  if (backToTop) site.backToTop = backToTop;
  // Last: the order a menu edit writes them in (menu.ts, backToTop.ts), so a reload stores the same JSON.
  if (Array.isArray(value.menu)) site.menu = readSiteMenu(value.menu);
  return site;
}

/** The site for pages saved before sites existed. */
export function migratedSite(pages: PageStore): Site {
  for (const summary of pages.index().pages) {
    const menu = pages.load(summary.id)?.blocks.find((b) => b.kind === 'menu');
    if (menu?.kind === 'menu' && menu.brand.trim() !== '') return defaultSite(menu.brand);
  }
  return defaultSite(DEFAULT_SITE_NAME);
}

/** The site with a footer from before columns migrated (footerMigrate.ts); the same site when there is none. */
export function withColumns(site: Site, pages: PageStore): Site {
  if (!site.footer || site.footer.help) return site;
  return { ...site, footer: migrateFooter(site.footer.text, site.name, pages.index().pages) };
}

function storedSite(storage: KeyValueStorage): Site | undefined {
  const text = storage.getItem(SITE_KEY);
  if (text === null) return undefined;
  try {
    return readSite(JSON.parse(text));
  } catch {
    return undefined; // A corrupt site reads as absent.
  }
}

export function loadSite(storage: KeyValueStorage, pages: PageStore): Site {
  const stored = storedSite(storage);
  if (!stored) return migratedSite(pages);
  const site = withColumns(stored, pages);
  if (site !== stored) saveSite(storage, site);
  return site;
}

export function saveSite(storage: KeyValueStorage, site: Site): boolean {
  try {
    storage.setItem(SITE_KEY, JSON.stringify(site));
    return true;
  } catch {
    return false;
  }
}
