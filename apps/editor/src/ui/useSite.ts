/**
 * The site around the open page (model/site.ts): the page the editor shows is the stored page with the site's
 * top and footer added, and every edit goes through `change`, which splits the result back into the page and the
 * site. Site edits are saved at once and are not part of the page's undo history.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EditorDoc } from '../model/doc';
import { composePage, splitPage, type Site, type SitePage } from '../model/site';
import { loadSite, saveSite } from '../model/siteStore';
import type { KeyValueStorage } from '../model/storage';
import type { Documents } from './useDocuments';

export interface SiteState {
  site: Site;
  /** The open page with the site's top and footer. */
  doc: EditorDoc;
  /** The site's pages in order, the open one with its current title. */
  pages: SitePage[];
  change: Documents['change'];
  updateSite(update: (site: Site) => Site): void;
}

function sitePages(docs: Documents): SitePage[] {
  const listed = docs.pages.map((p) => ({ id: p.id, title: p.id === docs.doc.id ? docs.doc.title : p.title }));
  return listed.some((p) => p.id === docs.doc.id) ? listed : [...listed, { id: docs.doc.id, title: docs.doc.title }];
}

export function useSite(storage: KeyValueStorage, docs: Documents): SiteState {
  const [site, setSiteState] = useState<Site>(() => loadSite(storage, docs.store));
  const siteRef = useRef(site);
  const setSite = useCallback((next: Site) => {
    siteRef.current = next;
    setSiteState(next);
    saveSite(storage, next);
  }, [storage]);
  useEffect(() => {
    saveSite(storage, siteRef.current);
  }, [storage]);

  const pagesKey = JSON.stringify(sitePages(docs));
  const pages = useMemo<SitePage[]>(() => JSON.parse(pagesKey) as SitePage[], [pagesKey]);
  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  const doc = useMemo(() => composePage(docs.doc, site, pages), [docs.doc, site, pages]);

  const { change: changePage } = docs;
  const change = useCallback<Documents['change']>((update, coalesce) => {
    let nextSite: Site | undefined;
    changePage((page) => {
      const split = splitPage(update(composePage(page, siteRef.current, pagesRef.current)), page, siteRef.current);
      nextSite = split.site;
      return split.page;
    }, coalesce);
    if (nextSite && nextSite !== siteRef.current) setSite(nextSite);
  }, [changePage, setSite]);

  const updateSite = useCallback((update: (s: Site) => Site) => {
    const next = update(siteRef.current);
    if (next !== siteRef.current) setSite(next);
  }, [setSite]);

  return { site, doc, pages, change, updateSite };
}
