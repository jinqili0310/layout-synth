/**
 * The site in localStorage, under its own key next to the pages. A browser that has pages but no site yet (saved
 * before sites existed) gets one: its name is the first saved menu bar's brand, with the shared top and footer on
 * (R60); a page's own menu bar or footer stays in place of the site's (composePage). A footer saved before it had columns is migrated
 * when the site loads (footerMigrate.ts), and stored at once. So is a site saved before R60 without a footer: it
 * gets the default footer once (SITE_VERSION_KEY); from then on, a site without one is the user's choice.
 */
import { isSectionColour } from '../theme/packs';
import { readBackToTop } from './backToTop';
import { readLogo } from './logo';
import { readNavbar } from './navbar';
import { readBrandField } from './footerBrand';
import { migrateFooter } from './footerMigrate';
import { DEFAULT_SITE_NAME, defaultSite, newFooter, SITE_FOOTER, SITE_TOP, type MenuLink, type Site, type SiteBlockId, type SiteFooter } from './site';
import type { KeyValueStorage, PageStore } from './storage';
import type { SiteLink } from './webLinks';
import type { SectionTone } from './doc';

export const SITE_KEY = 'layout-editor:site';
/** The site's storage version: '2' once the R60 footer migration has run, after which no footer means "turned off". */
export const SITE_VERSION_KEY = 'layout-editor:site-version';
const SITE_VERSION = '2';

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

function brandOf(pages: PageStore): string {
  for (const summary of pages.index().pages) {
    const menu = pages.load(summary.id)?.blocks.find((b) => b.kind === 'menu');
    if (menu?.kind === 'menu' && menu.brand.trim() !== '') return menu.brand;
  }
  return DEFAULT_SITE_NAME;
}

/** The site for pages saved before sites existed: a new site (a page's own menu bar or footer stays in place of the site's). */
export function migratedSite(pages: PageStore): Site {
  return defaultSite(brandOf(pages));
}

/**
 * The engine explainer (`?sample=engine`) is a developer fixture, not a merchant site: with no stored site it keeps
 * the bare site it always had, no top and no footer, so the engine e2e scripts see only the sample's own blocks.
 */
const isEngineSample = (search: string): boolean => new URLSearchParams(search).get('sample') === 'engine';

/** A site saved before R60 with no footer, with the default one (inverse, as a new site's); the same site otherwise. */
export function withDefaultFooter(site: Site): Site {
  if (site.footer) return site;
  const tones = { [SITE_FOOTER]: 'inverse', ...site.tones };
  return readSite({ ...site, footer: newFooter(site.name), tones }) ?? site;
}

/** Whether the stored site is one the user never changed: what migratedSite gives now or gave before R60. */
export function untouchedSite(text: string | null, pages: PageStore): boolean {
  if (text === null) return true;
  const now = migratedSite(pages);
  const before: Site = { name: now.name, top: false };
  return [now, before, withDefaultFooter(before)].some((site) => text === JSON.stringify(site));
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

/** Whether the R60 footer migration is still to run in this browser; marks it as run. */
function footerMigrationDue(storage: KeyValueStorage): boolean {
  if (storage.getItem(SITE_VERSION_KEY) === SITE_VERSION) return false;
  try {
    storage.setItem(SITE_VERSION_KEY, SITE_VERSION);
  } catch {
    // Storage full: the migration runs again on the next load, which gives the same site.
  }
  return true;
}

export function loadSite(storage: KeyValueStorage, pages: PageStore, search = ''): Site {
  const stored = storedSite(storage);
  const due = footerMigrationDue(storage);
  if (!stored) return isEngineSample(search) ? { name: brandOf(pages), top: false } : migratedSite(pages);
  const columns = withColumns(stored, pages);
  const site = due ? withDefaultFooter(columns) : columns;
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
