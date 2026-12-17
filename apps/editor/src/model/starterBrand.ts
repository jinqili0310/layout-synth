/**
 * The starter's footer branding (R45, docs/editor/starter.md): a brand mark, a tagline, two example social links
 * and a copyright line that fills in the year and name. A fresh starter has them from starter.json; a browser whose
 * footer is still the starter's footer from before them (version 4 and older, its R26 migration included) gets them
 * once, from the landing plan (landing.ts), as one undo step. A footer the merchant has changed in any way is left
 * as it is.
 */
import type { Site, SiteFooter } from './site';
import { DATA } from './starterData';

/** The starter's footer before R45, as a version 4 browser stores it. */
const OLD_FOOTER: SiteFooter = {
  text: DATA.site.footer.text,
  help: DATA.site.footer.help.map((l) => ({ ...l })),
  note: '\u00A9 2026 Fernwood Coffee',
};

function canonical(value: unknown): string {
  return JSON.stringify(value, (_, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v));
}

/** The starter's footer as starter.json gives it; a fresh copy on every call. */
export function starterFooter(): SiteFooter {
  const { text, help, note, mark, tagline, social } = DATA.site.footer;
  return { text, help: help.map((l) => ({ ...l })), note, mark, tagline, social: social.map((l) => ({ ...l })) };
}

/** Whether the site still has the starter's name and its footer from before the branding, unedited. */
export function hasOldStarterFooter(site: Site): boolean {
  return site.name === DATA.site.name && site.footer !== undefined && canonical(site.footer) === canonical(OLD_FOOTER);
}

/** The site with the starter's footer branding, when its footer is the old starter footer; the same site otherwise. */
export function withStarterBrand(site: Site): Site {
  return hasOldStarterFooter(site) ? { ...site, footer: starterFooter() } : site;
}
