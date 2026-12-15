/**
 * The site in localStorage, under its own key next to the pages. A browser that has pages but no site yet (saved
 * before sites existed) gets one: its name is the first saved menu bar's brand, and nothing is added to its
 * pages until the user turns the shared top or footer on, so no saved page changes.
 */
import { isSectionColour } from '../theme/packs';
import { DEFAULT_SITE_NAME, defaultSite, SITE_FOOTER, SITE_TOP, type MenuLink, type Site, type SiteBlockId } from './site';
import type { KeyValueStorage, PageStore } from './storage';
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

/** A stored site, or undefined when the value does not have a site's shape. */
export function readSite(value: unknown): Site | undefined {
  if (!isRecord(value) || typeof value.name !== 'string' || typeof value.top !== 'boolean') return undefined;
  const site: Site = { name: value.name, top: value.top };
  if (isRecord(value.footer) && typeof value.footer.text === 'string') site.footer = { text: value.footer.text };
  if (Array.isArray(value.hidden)) {
    const hidden = value.hidden.filter((id): id is string => typeof id === 'string');
    if (hidden.length > 0) site.hidden = hidden;
  }
  const tones = readTones(value.tones);
  if (tones) site.tones = tones;
  // After the tones: the order a menu edit writes them in (menu.ts), so a reload stores the same JSON.
  if (Array.isArray(value.menu)) site.menu = readMenu(value.menu);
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

export function loadSite(storage: KeyValueStorage, pages: PageStore): Site {
  const text = storage.getItem(SITE_KEY);
  if (text !== null) {
    try {
      const site = readSite(JSON.parse(text));
      if (site) return site;
    } catch {
      // A corrupt site reads as absent.
    }
  }
  return migratedSite(pages);
}

export function saveSite(storage: KeyValueStorage, site: Site): boolean {
  try {
    storage.setItem(SITE_KEY, JSON.stringify(site));
    return true;
  } catch {
    return false;
  }
}
