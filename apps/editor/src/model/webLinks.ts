/**
 * Menu links to web addresses outside the site (docs/editor/site.md): an Instagram page, a booking site. The address
 * follows a button's web-link rule (https only; model/buttonLinks.ts validUrl). An invalid address is kept and
 * flagged in the editor, and goes nowhere in Preview and a download, as a button's does.
 */
import type { MenuLink } from './site';

export interface WebLink {
  url: string;
  label: string;
}

/** A link of the menu: a page of the site, or a web address. The footer's Help links are pages only. */
export type SiteLink = MenuLink | WebLink;

export function isWebLink(link: SiteLink): link is WebLink {
  return 'url' in link;
}

/** A web address's name, for a web link without a valid label: its site's name, as "Instagram"; else "Link". */
export function webTitle(url: string): string {
  try {
    const name = new URL(url.trim()).hostname.replace(/^www\./, '').split('.')[0] ?? '';
    return name ? name.charAt(0).toUpperCase() + name.slice(1) : 'Link';
  } catch {
    return 'Link';
  }
}
