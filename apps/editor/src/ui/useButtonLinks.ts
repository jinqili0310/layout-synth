/**
 * What the editor shows of buttons' links (docs/editor/buttons.md): where each button really goes (the canvas's
 * tooltips and the Block tab's readout), the choices of "Links to", and the warnings of broken links, merged into the
 * page's problems for the Block tab and the outline.
 */
import { useMemo } from 'react';
import { pageTargets, type Target } from '../export/targets';
import { hasButtonLinks, laidOutIndices } from '../model/buttonLinks';
import type { EditorDoc } from '../model/doc';
import { linkContext, pageLinkWarnings } from '../model/linkCheck';
import type { DerivedPage } from '../model/page';
import { sectionGroups, sectionName } from '../model/sections';
import type { SitePage } from '../model/site';
import { chosenLinks } from './siteSources';

type Problem = { empty: boolean; message: string };

export interface LinkChoices {
  /** The site's other pages. */
  pages: readonly SitePage[];
  /** The page's sections: the block a link to it scrolls to, and its name. */
  sections: readonly { id: string; name: string }[];
  /** Whether the page has a product, so "Add to cart" is offered. */
  product: boolean;
  /** Per block, per doc label: where the button goes without a chosen link, in words. */
  automatic: ReadonlyMap<string, readonly string[]>;
}

export interface ButtonLinksView {
  choices: LinkChoices;
  /** Per block, per laid-out button: where it goes, in words (the canvas's tooltips). */
  tips: ReadonlyMap<string, readonly string[]>;
  problems: ReadonlyMap<string, Problem>;
}

interface Names {
  titles: ReadonlyMap<string, string>;
  sections: ReadonlyMap<string, string>;
}

/** A target in the words of the Block tab: "Page: Shop", "Section: Visit us", "Add to cart", "Web: … (new tab)". */
export function describeTarget(target: Target | null | undefined, names: Names): string {
  if (!target) return 'Nowhere';
  if ('page' in target) return `Page: ${names.titles.get(target.page) ?? 'a deleted page'}`;
  if ('anchor' in target) return `Section: ${names.sections.get(target.anchor) ?? 'this page'}`;
  if ('broken' in target) return `Broken: ${target.broken}`;
  if ('href' in target) {
    if (target.href.startsWith('mailto:')) return `Email: ${target.href.slice(7)}`;
    if (target.href.startsWith('tel:')) return `Phone: ${target.href.slice(4)}`;
    return `Web: ${target.href} (new tab)`;
  }
  return { add: 'Add to cart', choose: 'Options', submit: 'Sends the form' }[target.action];
}

function sectionsOf(doc: EditorDoc): { id: string; name: string }[] {
  return sectionGroups(doc.blocks).flatMap((g) => {
    const id = g.ids[0];
    return g.shared || id === undefined ? [] : [{ id, name: sectionName(g.key, doc.blocks) }];
  });
}

function names(pages: readonly SitePage[], sections: readonly { id: string; name: string }[], doc: EditorDoc): Names {
  const byBlock = new Map(sections.map((s) => [s.id, s.name]));
  for (const block of doc.blocks) if (block.kind === 'heading' && !byBlock.has(block.id)) byBlock.set(block.id, block.text);
  return { titles: new Map(pages.map((p) => [p.id, p.title])), sections: byBlock };
}

/** Per block: the laid-out buttons' descriptions, and the doc labels' (an empty label goes nowhere). */
function describeAll(doc: EditorDoc, links: Record<string, (Target | null)[]>, words: Names, docAligned: boolean): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const block of doc.blocks) {
    if (!hasButtonLinks(block)) continue;
    const laid = (links[block.id] ?? []).map((t) => describeTarget(t, words));
    if (!docAligned) {
      out.set(block.id, laid);
      continue;
    }
    const at = new Map(laidOutIndices(block).map((doc, i) => [doc, laid[i] ?? 'Nowhere']));
    out.set(block.id, block.labels.map((_, i) => at.get(i) ?? 'Nowhere'));
  }
  return out;
}

function withWarnings(problems: ReadonlyMap<string, Problem>, warnings: ReadonlyMap<string, string>): ReadonlyMap<string, Problem> {
  if (warnings.size === 0) return problems;
  const out = new Map(problems);
  for (const [id, warning] of warnings) {
    const had = out.get(id);
    out.set(id, had ? { empty: had.empty, message: `${had.message} ${warning}` } : { empty: false, message: warning });
  }
  return out;
}

export function useButtonLinks(doc: EditorDoc, derived: DerivedPage, pages: readonly SitePage[]): ButtonLinksView {
  return useMemo(() => {
    const self = pages.find((p) => p.id === doc.id) ?? { id: doc.id, title: doc.title };
    const sections = sectionsOf(doc);
    const words = names(pages, sections, doc);
    const real = pageTargets(self, derived.page.blocks, pages, undefined, chosenLinks(doc)).links;
    const guess = pageTargets(self, derived.page.blocks, pages).links;
    const product = doc.blocks.some((b) => b.kind === 'price');
    return {
      choices: { pages: pages.filter((p) => p.id !== doc.id), sections, product, automatic: describeAll(doc, guess, words, true) },
      tips: describeAll(doc, real, words, false),
      problems: withWarnings(derived.problems, pageLinkWarnings(doc.blocks, linkContext(doc.blocks, pages))),
    };
  }, [doc, derived, pages]);
}
