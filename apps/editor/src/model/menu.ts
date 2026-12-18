/**
 * Editing the menu's links (site.ts). The first edit turns the links that follow the pages into the site's own
 * list: from then on pages added later stay out of the menu until the merchant adds them. Every edit returns a new
 * site, so the editor's history keeps it as one undo step.
 */
import { MAX_LINKS, menuEntries, type MenuEntry, type Site, type SitePage } from './site';
import { isWebLink, type SiteLink } from './webLinks';

function linkOf(e: MenuEntry): SiteLink {
  if (e.url !== undefined) return { url: e.url, label: e.custom ?? '' };
  return e.custom === undefined ? { page: e.page } : { page: e.page, label: e.custom };
}

const toPage = (links: readonly SiteLink[], page: string): boolean => links.some((l) => !isWebLink(l) && l.page === page);

/** The site with its own menu list, made by `edit` from the links the menu shows now. */
export function editMenu(site: Site, pages: readonly SitePage[], edit: (links: SiteLink[]) => SiteLink[]): Site {
  const links = menuEntries(site, pages).map(linkOf);
  const { hidden: _hidden, ...rest } = site;
  return { ...rest, menu: edit(links).slice(0, MAX_LINKS) };
}

/** Pages that can be added to the menu: those not in it, while it has room. */
export function pagesOffMenu(site: Site, pages: readonly SitePage[]): SitePage[] {
  const entries = menuEntries(site, pages);
  if (entries.length >= MAX_LINKS) return [];
  const on = new Set(entries.map((e) => e.page));
  return pages.filter((p) => !on.has(p.id));
}

export function addLink(site: Site, pages: readonly SitePage[], page: string): Site {
  return editMenu(site, pages, (links) => (toPage(links, page) ? links : [...links, { page }]));
}

export function removeLink(site: Site, pages: readonly SitePage[], index: number): Site {
  return editMenu(site, pages, (links) => links.filter((_, i) => i !== index));
}

/** The link at `from` moved to place `to` (both in the list as shown); the same site when it stays put. */
export function moveLinkTo(site: Site, pages: readonly SitePage[], from: number, to: number): Site {
  const count = menuEntries(site, pages).length;
  if (from === to || from < 0 || to < 0 || from >= count || to >= count) return site;
  return editMenu(site, pages, (links) => {
    const rest = links.filter((_, i) => i !== from);
    return [...rest.slice(0, to), ...links.slice(from, from + 1), ...rest.slice(to)];
  });
}

export function moveLink(site: Site, pages: readonly SitePage[], index: number, delta: number): Site {
  return moveLinkTo(site, pages, index, index + delta);
}

/**
 * A link with the merchant's label; an empty label goes back to the page title. A web link keeps the text as typed
 * (empty shows its site's name, webLinks.ts).
 */
export function relabelLink(site: Site, pages: readonly SitePage[], index: number, label: string): Site {
  return editMenu(site, pages, (links) => links.map((l, i): SiteLink => {
    if (i !== index) return l;
    if (isWebLink(l)) return { url: l.url, label };
    return label.trim() === '' ? { page: l.page } : { page: l.page, label };
  }));
}

/** A link to another page; a page link's own label, if any, stays. */
export function retargetLink(site: Site, pages: readonly SitePage[], index: number, page: string): Site {
  return editMenu(site, pages, (links) => (toPage(links, page) ? links : links.map((l, i) => (i !== index ? l : isWebLink(l) ? { page } : { ...l, page }))));
}

/** A link turned into a web link to `url`, keeping the label it shows; a web link only changes its address. */
export function retargetWeb(site: Site, pages: readonly SitePage[], index: number, url: string): Site {
  const entry = menuEntries(site, pages)[index];
  if (!entry) return site;
  return editMenu(site, pages, (links) => links.map((l, i) => (i !== index ? l : { url, label: isWebLink(l) ? l.label : entry.label })));
}

/** A web link added at the end, while the menu has room (webLinks.ts). */
export function addWebLink(site: Site, pages: readonly SitePage[], url: string, label: string): Site {
  return editMenu(site, pages, (links) => [...links, { url: url.trim(), label: label.trim() }]);
}

/** A web link's address, as typed: an invalid one is flagged in the editor, not dropped. */
export function setWebUrl(site: Site, pages: readonly SitePage[], index: number, url: string): Site {
  return editMenu(site, pages, (links) => links.map((l, i) => (i === index && isWebLink(l) ? { url, label: l.label } : l)));
}

/** Whether a page has a link in the menu. */
export function inMenu(site: Site, pages: readonly SitePage[], page: string): boolean {
  return menuEntries(site, pages).some((e) => e.page === page);
}

/**
 * A page put in or taken out of the menu from its card (All pages). While the menu follows the pages this only
 * changes which pages are left out, so pages keep their order; once it is the site's own list, the page's link
 * is added at the end or removed.
 */
export function setInMenu(site: Site, pages: readonly SitePage[], page: string, on: boolean): Site {
  if (site.menu) {
    const index = menuEntries(site, pages).findIndex((e) => e.page === page);
    if (on) return index < 0 ? addLink(site, pages, page) : site;
    return index < 0 ? site : removeLink(site, pages, index);
  }
  const hidden = new Set(site.hidden);
  if (on) hidden.delete(page);
  else hidden.add(page);
  const { name, top, footer, hidden: _hidden, ...rest } = site;
  // In readSite's order (siteStore.ts), so a reload stores the same JSON.
  return { name, top, ...(footer ? { footer } : {}), ...(hidden.size > 0 ? { hidden: [...hidden] } : {}), ...rest };
}

/**
 * The link at `index` taken out of the menu (R58). A page link leaves a menu that follows the pages as setInMenu
 * does, so the menu keeps following them; anything else makes the menu the site's own list.
 */
export function dropLink(site: Site, pages: readonly SitePage[], index: number): Site {
  const entry = menuEntries(site, pages)[index];
  if (!entry) return site;
  return !site.menu && entry.url === undefined ? setInMenu(site, pages, entry.page, false) : removeLink(site, pages, index);
}

/** A page's link put in the menu, while it has room: back in page order while the menu follows the pages, else at the end. */
export function addPageLink(site: Site, pages: readonly SitePage[], page: string): Site {
  return pagesOffMenu(site, pages).some((p) => p.id === page) ? setInMenu(site, pages, page, true) : site;
}
