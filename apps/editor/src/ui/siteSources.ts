/**
 * The site's pages as Download and Preview export them (docs/editor/preview.md): each page with the site's top and
 * footer, and its live data, the targets of its links and buttons (export/targets.ts). Link targets are derived from
 * the labels, so a page needs nothing stored to work in Preview.
 */
import type { LayoutPage } from '@layout-synth/layout';
import type { Colours, PageSource } from '../export/download';
import { fileNameFor } from '../export/html';
import { pageTargets, thanksPage } from '../export/targets';
import type { LiveData } from '../export/types';
import type { EditorDoc } from '../model/doc';
import { derivePage } from '../model/page';
import { sectionKeys } from '../model/sections';
import { composePage, helpEntries, menuEntries, type Site, type SitePage } from '../model/site';

export function coloursOf(doc: EditorDoc): Colours {
  return {
    ...(doc.tones ? { sections: Object.fromEntries(sectionKeys(doc.blocks)), tones: doc.tones } : {}),
    ...(doc.theme ? { theme: doc.theme } : {}),
  };
}

export function liveData(self: SitePage, page: LayoutPage, pages: readonly SitePage[], site?: Site): LiveData {
  const thanks = thanksPage(pages);
  return {
    id: self.id,
    files: Object.fromEntries(pages.map((p) => [p.id, fileNameFor(p.title)])),
    ...(thanks ? { thanks } : {}),
    ...pageTargets(self, page.blocks, pages, site && { menu: menuEntries(site, pages).map((e) => e.page), help: helpEntries(site, pages).map((e) => e.page) }),
  };
}

/** The page in the site, or a lone page when the site does not list it. */
function selfOf(doc: EditorDoc, pages: readonly SitePage[]): SitePage {
  return pages.find((p) => p.id === doc.id) ?? { id: doc.id, title: doc.title || 'Untitled' };
}

/** The open page, already composed and derived by the editor; `layout` when the canvas's layout is its own. */
export function openSource(doc: EditorDoc, page: LayoutPage, site: Site, pages: readonly SitePage[], layout?: PageSource['layout']): PageSource {
  const self = selfOf(doc, pages);
  return { title: doc.title || 'Untitled', page, ...(layout ? { layout } : {}), colours: coloursOf(doc), live: liveData(self, page, pages, site) };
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
    sources.push({ title: self.title, page, colours: coloursOf(doc), live: liveData(self, page, pages, site) });
  }
  return sources;
}
