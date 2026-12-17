/**
 * Broken button links (docs/editor/buttons.md): a chosen link to a page that was deleted, a section that was
 * removed, Add to cart on a page with nothing to buy, or an address that is not valid. They are kept in the page,
 * and flagged in the Block tab and the outline until the merchant chooses again.
 */
import { addressProblem, hasButtonLinks, linksOf, type ButtonLink } from './buttonLinks';
import type { DocBlock } from './doc';
import { normalizeText } from './normalize';

export interface LinkContext {
  /** The site's pages, by id. */
  pages: ReadonlyMap<string, string>;
  /** The ids of the page's blocks. */
  blocks: ReadonlySet<string>;
  /** Whether the page sells something (it has a price block), so Add to cart has a product. */
  product: boolean;
}

export function linkContext(blocks: readonly DocBlock[], pages: readonly { id: string; title: string }[]): LinkContext {
  return { pages: new Map(pages.map((p) => [p.id, p.title])), blocks: new Set(blocks.map((b) => b.id)), product: blocks.some((b) => b.kind === 'price') };
}

export function linkProblem(link: ButtonLink, ctx: LinkContext): string | undefined {
  if ('page' in link) return ctx.pages.has(link.page) ? undefined : 'goes to a page that was deleted';
  if ('anchor' in link) return ctx.blocks.has(link.anchor) ? undefined : 'goes to a section that was removed';
  if ('action' in link) return ctx.product ? undefined : 'adds to the cart, but this page has no price';
  return addressProblem(link) === undefined ? undefined : 'has an address that is not valid';
}

export interface BrokenLink {
  index: number;
  label: string;
  problem: string;
}

export function brokenLinks(block: DocBlock, ctx: LinkContext): BrokenLink[] {
  if (!hasButtonLinks(block) || !block.targets) return [];
  return linksOf(block).flatMap((link, index) => {
    const problem = link ? linkProblem(link, ctx) : undefined;
    return problem ? [{ index, label: normalizeText(block.labels[index] ?? '') || `Button ${index + 1}`, problem }] : [];
  });
}

/** The warning of a block with broken links, in the Block tab's and the outline's words. */
export function linkWarning(broken: readonly BrokenLink[]): string | undefined {
  if (broken.length === 0) return undefined;
  return `${broken.map((b) => `"${b.label}" ${b.problem}`).join('; ')}. Choose where it links to.`;
}

/** Every block of a page whose warnings include a broken link. */
export function pageLinkWarnings(blocks: readonly DocBlock[], ctx: LinkContext): Map<string, string> {
  const out = new Map<string, string>();
  for (const block of blocks) {
    const warning = linkWarning(brokenLinks(block, ctx));
    if (warning) out.set(block.id, warning);
  }
  return out;
}

/** The buttons of these pages that link to a page: what deleting it would break. */
export function buttonsLinkingTo(pageId: string, docs: readonly { title: string; blocks: readonly DocBlock[] }[]): string[] {
  return docs.flatMap((doc) => doc.blocks.flatMap((block) => (hasButtonLinks(block)
    ? linksOf(block).flatMap((link, i) => (link && 'page' in link && link.page === pageId ? [`"${normalizeText(block.labels[i] ?? '') || `Button ${i + 1}`}" on ${doc.title || 'Untitled'}`] : []))
    : [])));
}
