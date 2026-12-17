/**
 * The site's pages as Download and Preview export them (docs/editor/preview.md): each page with the site's top and
 * footer, and its live data, the targets of its links and buttons (export/targets.ts). Link targets are derived from
 * the labels, so a page needs nothing stored to work in Preview; a button's chosen link (buttonLinks.ts) replaces
 * its guess.
 */
import type { LayoutPage } from '@layout-synth/layout';
import type { Colours, PageSource } from '../export/download';
import { fileNameFor } from '../export/html';
import { pageTargets, thanksPage, type ChosenLinks } from '../export/targets';
import { hasButtonLinks, layoutLinks, type ButtonLink } from '../model/buttonLinks';
import type { LiveData } from '../export/types';
import type { EditorDoc } from '../model/doc';
import { derivePage } from '../model/page';
import { sectionKeys } from '../model/sections';
import { shownSocial } from '../model/footerSocial';
import { composePage, helpEntries, menuEntries, type Site, type SitePage } from '../model/site';

export function coloursOf(doc: EditorDoc): Colours {
  return {
    ...(doc.tones ? { sections: Object.fromEntries(sectionKeys(doc.blocks)), tones: doc.tones } : {}),
    ...(doc.theme ? { theme: doc.theme } : {}),
  };
}

/** The links chosen for the page's buttons, lined up with the labels it lays out. */
export function chosenLinks(doc: EditorDoc): ChosenLinks {
  const out: Record<string, (ButtonLink | null)[]> = {};
  for (const block of doc.blocks) {
    const links = hasButtonLinks(block) ? layoutLinks(block) : undefined;
    if (links) out[block.id] = links;
  }
  return out;
}

export function liveData(self: SitePage, page: LayoutPage, pages: readonly SitePage[], site?: Site, chosen?: ChosenLinks): LiveData {
  const thanks = thanksPage(pages);
  return {
    id: self.id,
    files: Object.fromEntries(pages.map((p) => [p.id, fileNameFor(p.title)])),
    ...(thanks ? { thanks } : {}),
    ...pageTargets(self, page.blocks, pages, site && {
      menu: menuEntries(site, pages).map((e) => (e.url === undefined ? e.page : { url: e.url })),
      help: helpEntries(site, pages).map((e) => e.page),
      social: shownSocial(site.footer?.social).map((s) => s.href),
    }, chosen),
    ...(site?.backToTop ? { backToTop: site.backToTop } : {}),
    ...(site?.logo?.image ? { logo: site.logo.image } : {}),
  };
}

/** The page in the site, or a lone page when the site does not list it. */
function selfOf(doc: EditorDoc, pages: readonly SitePage[]): SitePage {
  return pages.find((p) => p.id === doc.id) ?? { id: doc.id, title: doc.title || 'Untitled' };
}

/** The open page, already composed and derived by the editor; `layout` when the canvas's layout is its own. */
export function openSource(doc: EditorDoc, page: LayoutPage, site: Site, pages: readonly SitePage[], layout?: PageSource['layout']): PageSource {
  const self = selfOf(doc, pages);
  return { title: doc.title || 'Untitled', page, ...(layout ? { layout } : {}), colours: coloursOf(doc), live: liveData(self, page, pages, site, chosenLinks(doc)) };
}

/** The site's other pages, as stored, in the site's order; a page that cannot be read is left out. */
export function otherSources(openId: string, site: Site, pages: readonly SitePage[], load: (id: string) => EditorDoc | undefined): PageSource[] {
  const sources: PageSource[] = [];
  for (const self of pages) {
    if (self.id === openId) continue;
    const stored = load(self.id);
    if (!stored) continue;
    const doc = composePage(stored, site, pages);
    const { page } = derivePage(doc);
    sources.push({ title: self.title, page, colours: coloursOf(doc), live: liveData(self, page, pages, site, chosenLinks(doc)) });
  }
  return sources;
}
