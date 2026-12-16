/**
 * A footer saved before it had columns (only `text`, no `help` list) as the new footer (SPEC 2.5 `footer`): a
 * leading "(c) …" sentence becomes the copyright line, with ©; a trailing "Help: FAQ, Shipping & returns, Contact
 * us." becomes Help links when every item names a page; what is left is the info text. siteStore.ts does this when
 * it loads the site, so it is never an undo step. The old starter's text becomes exactly the new starter's footer.
 */
import { newFooter, type MenuLink, type SiteFooter, type SitePage } from './site';

const COPYRIGHT = /^\s*(?:\(c\)|©)\s*([^.]*[^.\s])\.?(?:\s+|$)/i;
const HELP = /(?:^|\s+)Help:\s*([^.]+)\.?\s*$/i;

/** The page an item names: its title, or its title followed by more words ("Contact us" for "Contact"). */
function pageNamed(item: string, pages: readonly SitePage[]): MenuLink | undefined {
  const said = item.trim().toLowerCase();
  const page = pages.find((p) => p.title.trim().toLowerCase() === said) ?? pages.find((p) => p.title.trim() !== '' && said.startsWith(`${p.title.trim().toLowerCase()} `));
  if (!page) return undefined;
  return page.title.trim().toLowerCase() === said ? { page: page.id } : { page: page.id, label: item.trim() };
}

function helpLinks(list: string, pages: readonly SitePage[]): MenuLink[] | undefined {
  const items = list.split(/\s*,\s*|\s+and\s+/i).filter((s) => s.trim() !== '');
  const links = items.map((item) => pageNamed(item, pages));
  return links.length > 0 && links.every((l): l is MenuLink => l !== undefined) ? links : undefined;
}

export function migrateFooter(text: string, name: string, pages: readonly SitePage[]): SiteFooter {
  let rest = text;
  const copyright = COPYRIGHT.exec(rest);
  const note = copyright?.[1] === undefined ? undefined : `\u00A9 ${copyright[1]}`;
  if (copyright) rest = rest.slice(copyright[0].length);
  const help = HELP.exec(rest);
  const links = help?.[1] === undefined ? undefined : helpLinks(help[1], pages);
  if (help && links) rest = rest.slice(0, help.index);
  const info = rest.trim();
  return { text: info === '' ? newFooter(name).text : info, help: links ?? [], ...(note ? { note } : {}) };
}

/**
 * The footer with a "Help: …" sentence its migration left in the text (its pages were not there yet) made into Help
 * links, once every item names a page; the same footer otherwise. The landing plan (landing.ts) runs it after it
 * adds the starter's pages to an older browser.
 */
export function withHelpLinks(footer: SiteFooter, pages: readonly SitePage[]): SiteFooter {
  if (footer.help && footer.help.length > 0) return footer;
  const help = HELP.exec(footer.text);
  const links = help?.[1] === undefined ? undefined : helpLinks(help[1], pages);
  if (!help || !links) return footer;
  const info = footer.text.slice(0, help.index).trim();
  return { ...footer, text: info === '' ? footer.text : info, help: links };
}
