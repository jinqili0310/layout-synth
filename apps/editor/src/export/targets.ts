/**
 * Where each menu item, button, form and product card of a page goes in Preview and in a download
 * (docs/editor/preview.md). The targets follow from the labels and the site's pages (the menu's links from the pages
 * they link to), so every page works as a visitor's page without the merchant setting anything, and the same page
 * always gives the same targets. A button can also be given its own link (model/buttonLinks.ts, docs/editor/buttons.md),
 * which replaces the guess for that button only.
 */
import type { Block } from '@layout-synth/layout';
import { addressHref, type ButtonLink } from '../model/buttonLinks';
import { linkLabel, SITE_FOOTER, SITE_TOP, type SitePage } from '../model/site';

/**
 * Another page, a block of this page, an action of the in-page cart, an address outside the site (an email, a phone,
 * or a web page, which opens in a new tab), or a chosen link that no longer goes anywhere (the editor flags it).
 */
export type Target = { page: string } | { anchor: string } | { action: 'add' | 'choose' | 'submit' } | { href: string; external?: true } | { broken: string };

/** The links chosen for buttons: per block id, one per label the page lays out (null: the guess). */
export type ChosenLinks = Readonly<Record<string, readonly (ButtonLink | null)[]>>;

/** What the page's cart adds: the page's product, from its first price block. */
export interface CartProduct {
  name: string;
  price: string;
  detail?: string;
}

export interface PageTargets {
  /** Per block, one target per item (menu: brand first; buttons; footer: menu then Help links; a form's submit; a card or picture: one). */
  links: Record<string, (Target | null)[]>;
  product?: CartProduct;
}

const STOP = new Set(['a', 'an', 'the', 'to', 'us', 'it', 'as', 'of', 'and', 'or', 'our', 'your', 'my', 'for', 'in', 'on', 'at', 'with', 'by', 'page']);
const BUY = /\b(add|buy|bag|basket|cart|order|purchase|subscribe|join)\b/i;

/** The words that tell pages apart: lower case, without small words, a plural "s" dropped. */
export function keyWords(text: string): string[] {
  return text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 0 && !STOP.has(w)).map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));
}

/**
 * The page a label names: the page whose menu label it is, else the page with the largest share of its title's
 * words in the label (the first such page on a tie). Undefined when no page shares a word with it.
 */
export function pageFor(label: string, pages: readonly SitePage[], self?: string): string | undefined {
  const others = pages.filter((p) => p.id !== self);
  const exact = others.find((p) => linkLabel(p.title).toLowerCase() === label.trim().toLowerCase());
  if (exact) return exact.id;
  const said = new Set(keyWords(label));
  let best: { id: string; share: number } | undefined;
  for (const p of others) {
    const words = keyWords(p.title);
    const share = words.length === 0 ? 0 : words.filter((w) => said.has(w)).length / words.length;
    if (share > 0 && (!best || share > best.share)) best = { id: p.id, share };
  }
  return best?.id;
}

/** A heading of this page that has every word of the label: a same-page link, as "Visit us" to "Visit us". */
function anchorFor(label: string, blocks: readonly Block[]): string | undefined {
  const said = keyWords(label);
  if (said.length === 0) return undefined;
  return blocks.find((b) => b.kind === 'heading' && said.every((w) => keyWords(b.text).includes(w)))?.id;
}

export function productOf(blocks: readonly Block[], title: string): CartProduct | undefined {
  const price = blocks.find((b) => b.kind === 'price');
  if (price?.kind !== 'price') return undefined;
  const detail = price.plan.toLowerCase() !== title.toLowerCase() ? price.plan : price.period;
  return { name: title, price: price.amount, ...(detail ? { detail } : {}) };
}

/**
 * A row of buttons: a page its label names, else Add to the cart for a buying word on a page with a product.
 * A row where nothing resolves, on a product page, is a choice of options (a grind, a size). Anything left goes to
 * a heading of the page with the same words, or nowhere.
 */
function buttonTargets(labels: readonly string[], blocks: readonly Block[], pages: readonly SitePage[], self: string, product: boolean): (Target | null)[] {
  const first = labels.map((label): Target | null => {
    const page = pageFor(label, pages, self);
    if (page) return { page };
    return product && BUY.test(label) ? { action: 'add' } : null;
  });
  if (product && first.every((t) => t === null)) return labels.map(() => ({ action: 'choose' }));
  return first.map((t, i) => {
    if (t) return t;
    const anchor = anchorFor(labels[i] ?? '', blocks);
    return anchor ? { anchor } : null;
  });
}

/** A chosen link as a target, if it still goes somewhere. */
function chosenTarget(link: ButtonLink, blocks: readonly Block[], pages: readonly SitePage[], product: boolean): Target {
  if ('page' in link) return pages.some((p) => p.id === link.page) ? { page: link.page } : { broken: 'The page this button linked to was deleted.' };
  if ('anchor' in link) return blocks.some((b) => b.id === link.anchor) ? { anchor: link.anchor } : { broken: 'The section this button linked to was removed.' };
  if ('action' in link) return product ? { action: 'add' } : { broken: 'This page has nothing to add to the cart.' };
  const href = addressHref(link);
  if (href === undefined) return { broken: 'This button\'s address is not valid.' };
  return 'url' in link ? { href, external: true } : { href };
}

function withChosen(guess: (Target | null)[], chosen: readonly (ButtonLink | null)[] | undefined, blocks: readonly Block[], pages: readonly SitePage[], product: boolean): (Target | null)[] {
  if (!chosen) return guess;
  return guess.map((t, i) => {
    const link = chosen[i];
    return link ? chosenTarget(link, blocks, pages, product) : t;
  });
}

/** A card or price whose name is a page's title (the text before a comma, as "Ridge single origin, $18"). */
function coverTarget(block: Block, pages: readonly SitePage[], self: string): Target | undefined {
  const name = block.kind === 'card' ? block.title : block.kind === 'price' ? block.plan : undefined;
  const head = name?.split(',')[0]?.trim().toLowerCase();
  const page = head ? pages.find((p) => p.id !== self && p.title.trim().toLowerCase() === head) : undefined;
  return page ? { page: page.id } : undefined;
}

/** Where a menu link goes: a page id, or a web address outside the site (model/webLinks.ts). */
export type MenuTarget = string | { url: string };

/** The pages of the site's links: the menu's (model/site.ts menuEntries), then the footer's Help list. */
export interface SiteLinks {
  menu: readonly MenuTarget[];
  help?: readonly string[];
  /** Where the footer's social icons go, in the block's `social` order (model/footerSocial.ts). */
  social?: readonly string[];
}

const toPage = (page: string | undefined): Target | null => (page === undefined ? null : { page });

/** A menu link's target: its page, or its web address in a new tab; an invalid address goes nowhere. */
function menuTarget(to: MenuTarget | undefined): Target | null {
  if (to === undefined || typeof to === 'string') return toPage(to);
  const href = addressHref({ url: to.url });
  return href === undefined ? { broken: 'This link\'s web address is not valid.' } : { href, external: true };
}

/** The site's menu and footer links go to their own pages, whatever their labels say. */
function siteLinks(block: Block, site: SiteLinks | undefined): (Target | null)[] | undefined {
  if (!site || (block.id !== SITE_TOP && block.id !== SITE_FOOTER)) return undefined;
  if (block.kind === 'menu') return block.links.map((_, i) => menuTarget(site.menu[i]));
  if (block.kind !== 'footer') return undefined;
  const social = (block.social ?? []).map((_, i): Target | null => {
    const href = site.social?.[i];
    if (href === undefined) return null;
    return href.startsWith('mailto:') ? { href } : { href, external: true };
  });
  return [...block.links.map((_, i) => menuTarget(site.menu[i])), ...(block.help ?? []).map((_, i) => toPage(site.help?.[i])), ...social];
}

interface ItemContext {
  blocks: readonly Block[];
  pages: readonly SitePage[];
  self: string;
  product: boolean;
  menu?: SiteLinks;
  chosen?: ChosenLinks;
}

function itemTargets(block: Block, ctx: ItemContext): (Target | null)[] | undefined {
  const { blocks, pages, self, product, menu } = ctx;
  const go = (label: string): Target | null => {
    const page = pageFor(label, pages);
    return page ? { page } : null;
  };
  const shared = siteLinks(block, menu);
  switch (block.kind) {
    case 'menu': return [pages[0] ? { page: pages[0].id } : null, ...(shared ?? block.links.map(go))];
    case 'footer': return shared ?? [...block.links, ...(block.help ?? [])].map(go);
    case 'buttons':
    case 'hero': return withChosen(buttonTargets(block.labels, blocks, pages, self, product), ctx.chosen?.[block.id], blocks, pages, product);
    case 'form': return [{ action: 'submit' }];
    default: {
      const cover = coverTarget(block, pages, self);
      return cover ? [cover] : undefined;
    }
  }
}

/**
 * Every target of a page (its blocks as laid out, the site's top and footer included); `site` is the pages of the
 * site's menu and Help links, in order. A footer's targets are its menu links, then its Help links. `chosen` is the
 * links the merchant chose for buttons.
 */
export function pageTargets(self: SitePage, blocks: readonly Block[], pages: readonly SitePage[], site?: SiteLinks, chosen?: ChosenLinks): PageTargets {
  const product = productOf(blocks, self.title);
  const links: PageTargets['links'] = {};
  const ctx: ItemContext = { blocks, pages, self: self.id, product: product !== undefined, ...(site ? { menu: site } : {}), ...(chosen ? { chosen } : {}) };
  blocks.forEach((block, i) => {
    const targets = itemTargets(block, ctx);
    if (targets) links[block.id] = targets;
    const next = blocks[i + 1];
    // A picture with its card beside it goes where the card goes.
    if (block.kind === 'image' && next && 'beside' in next && next.beside) {
      const cover = coverTarget(next, pages, self.id);
      if (cover) links[block.id] = [cover];
    }
  });
  return product ? { links, product } : { links };
}

/** The page an order or a sent form ends on: the first page whose title starts with "Thank". */
export function thanksPage(pages: readonly SitePage[]): string | undefined {
  return pages.find((p) => /^\s*thank/i.test(p.title))?.id;
}
