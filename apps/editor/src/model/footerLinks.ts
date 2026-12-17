/**
 * Editing the footer's Help links (site.ts `SiteFooter.help`), as model/menu.ts edits the menu's: pages only, at
 * most `MAX_LINKS`, each edit a new site, so the editor's history keeps it as one undo step.
 */
import { helpEntries, MAX_LINKS, type MenuLink, type Site, type SitePage } from './site';

/** The site with its Help list made by `edit` from the links the footer shows now; no change without a footer. */
export function editHelp(site: Site, pages: readonly SitePage[], edit: (links: MenuLink[]) => MenuLink[]): Site {
  if (!site.footer) return site;
  const links = helpEntries(site, pages).map((e): MenuLink => (e.custom === undefined ? { page: e.page } : { page: e.page, label: e.custom }));
  return { ...site, footer: { ...site.footer, help: edit(links).slice(0, MAX_LINKS) } };
}

/** Pages that can be added to the Help list: those not in it, while it has room. */
export function pagesOffHelp(site: Site, pages: readonly SitePage[]): SitePage[] {
  const entries = helpEntries(site, pages);
  if (!site.footer || entries.length >= MAX_LINKS) return [];
  const on = new Set(entries.map((e) => e.page));
  return pages.filter((p) => !on.has(p.id));
}

export function addHelp(site: Site, pages: readonly SitePage[], page: string): Site {
  return editHelp(site, pages, (links) => (links.some((l) => l.page === page) ? links : [...links, { page }]));
}

export function removeHelp(site: Site, pages: readonly SitePage[], index: number): Site {
  return editHelp(site, pages, (links) => links.filter((_, i) => i !== index));
}

export function moveHelp(site: Site, pages: readonly SitePage[], index: number, delta: number): Site {
  return editHelp(site, pages, (links) => {
    const to = index + delta;
    const link = links[index];
    if (!link || to < 0 || to >= links.length) return links;
    const rest = links.filter((_, i) => i !== index);
    return [...rest.slice(0, to), link, ...rest.slice(to)];
  });
}

/** A Help link with the merchant's label; an empty label goes back to the page title. */
export function relabelHelp(site: Site, pages: readonly SitePage[], index: number, label: string): Site {
  return editHelp(site, pages, (links) => links.map((l, i) => (i !== index ? l : label.trim() === '' ? { page: l.page } : { page: l.page, label })));
}

/** A Help link to another page; its own label, if any, stays. */
export function retargetHelp(site: Site, pages: readonly SitePage[], index: number, page: string): Site {
  return editHelp(site, pages, (links) => (links.some((l) => l.page === page) ? links : links.map((l, i) => (i === index ? { ...l, page } : l))));
}
