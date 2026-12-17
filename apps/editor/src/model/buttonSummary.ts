/**
 * A button's destination in a few words, for its summary row in the Block tab (R51, docs/editor/panel.md): "Shop
 * page", "Visit us section", "Add to cart", "hello@example.com", "google.com ↗". Automatic shows where the guess
 * goes (useButtonLinks describes it as "Page: Shop" and so on). `warn` says why a link must be fixed: it goes to a
 * page or section that is gone, or its address cannot be used.
 */
import { addressProblem, type ButtonLink } from './buttonLinks';

export interface Destination {
  text: string;
  warn?: string;
}

export interface DestinationNames {
  /** Page id to title, for the pages a button may link to. */
  pages: ReadonlyMap<string, string>;
  /** Section id to name, for this page's sections. */
  sections: ReadonlyMap<string, string>;
}

const GONE_PAGE = 'This button links to a page that was deleted: choose where it goes.';
const GONE_SECTION = 'This button links to a section that was removed: choose where it goes.';

/** "google.com ↗" for a web address (the leading www. dropped), or the address as typed when it is not one. */
export function hostOf(href: string): string {
  try {
    return `${new URL(href.trim()).hostname.replace(/^www\./, '')} ↗`;
  } catch {
    return href.trim();
  }
}

/** The words of an Automatic guess, from useButtonLinks's "Page: Shop", "Section: Visit us", "Web: … (new tab)". */
export function autoWords(auto: string): Destination {
  const [kind, ...rest] = auto.split(': ');
  const value = rest.join(': ');
  if (value === '') return { text: auto };
  if (kind === 'Page') return { text: `${value} page` };
  if (kind === 'Section') return { text: `${value} section` };
  if (kind === 'Email' || kind === 'Phone') return { text: value };
  if (kind === 'Web') return { text: hostOf(value.replace(/ \(new tab\)$/, '')) };
  if (kind === 'Broken') return { text: 'Broken link', warn: value };
  return { text: auto };
}

function addressWords(value: string, empty: string, link: ButtonLink): Destination {
  const warn = addressProblem(link);
  if (value.trim() === '') return { text: empty, warn };
  return { text: 'url' in link && !warn ? hostOf(value) : value.trim(), warn };
}

export function destinationOf(link: ButtonLink | null, auto: string, names: DestinationNames): Destination {
  if (!link) return autoWords(auto);
  if ('page' in link) {
    const title = names.pages.get(link.page);
    return title === undefined ? { text: 'A deleted page', warn: GONE_PAGE } : { text: `${title || 'Untitled'} page` };
  }
  if ('anchor' in link) {
    const name = names.sections.get(link.anchor);
    return name === undefined ? { text: 'A removed section', warn: GONE_SECTION } : { text: `${name} section` };
  }
  if ('mail' in link) return addressWords(link.mail, 'Email: no address yet', link);
  if ('tel' in link) return addressWords(link.tel, 'Phone: no number yet', link);
  if ('url' in link) return addressWords(link.url, 'Web: no address yet', link);
  return { text: 'Add to cart' };
}
