/**
 * The site around the open page (model/site.ts): the page the editor shows is the stored page with the site's
 * top and footer added, and every edit goes through `change`, which splits the result back into the page and the
 * site. The site is the aux state of the page history (useDocuments.ts), so a site edit is one undo step, and
 * undo restores the identical site.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EditorDoc } from '../model/doc';
import { composePage, splitPage, type Site, type SitePage } from '../model/site';
import { loadSite, saveSite } from '../model/siteStore';
import { PageStore, type KeyValueStorage } from '../model/storage';
import type { Aux, Documents } from './useDocuments';

export interface SiteStore {
  site: Site;
  aux: Aux<Site>;
}

export interface SiteState {
  site: Site;
  /** The open page with the site's top and footer. */
  doc: EditorDoc;
  /** The site's pages in order, the open one with its current title. */
  pages: SitePage[];
  change: Documents['change'];
  /** A site edit, one undo step; edits with the same `coalesce` key in quick succession are one step. */
  updateSite(update: (site: Site) => Site, coalesce?: string): void;
}

/** The stored site and its reader and writer for the page history; call before useDocuments. */
export function useSiteStore(storage: KeyValueStorage): SiteStore {
  const [site, setSiteState] = useState<Site>(() => loadSite(storage, new PageStore(storage), window.location.search));
  const siteRef = useRef(site);
  useEffect(() => {
    saveSite(storage, siteRef.current);
  }, [storage]);
  const aux = useMemo<Aux<Site>>(() => ({
    read: () => siteRef.current,
    write: (next) => {
      siteRef.current = next;
      setSiteState(next);
      saveSite(storage, next);
    },
  }), [storage]);
  return { site, aux };
}

function sitePages(docs: Documents<Site>): SitePage[] {
  const listed = docs.pages.map((p) => ({ id: p.id, title: p.id === docs.doc.id ? docs.doc.title : p.title }));
  return listed.some((p) => p.id === docs.doc.id) ? listed : [...listed, { id: docs.doc.id, title: docs.doc.title }];
}

export function useSite({ site }: SiteStore, docs: Documents<Site>): SiteState {
  const pagesKey = JSON.stringify(sitePages(docs));
  const pages = useMemo<SitePage[]>(() => JSON.parse(pagesKey) as SitePage[], [pagesKey]);
  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  const doc = useMemo(() => composePage(docs.doc, site, pages), [docs.doc, site, pages]);

  const { changeWith } = docs;
  const change = useCallback<Documents['change']>((update, coalesce) => {
    changeWith((page, before) => {
      const split = splitPage(update(composePage(page, before, pagesRef.current)), page, before);
      return { doc: split.page, aux: split.site };
    }, coalesce);
  }, [changeWith]);

  const updateSite = useCallback((update: (s: Site) => Site, coalesce?: string) => {
    changeWith((page, before) => ({ doc: page, aux: update(before) }), coalesce);
  }, [changeWith]);

  return { site, doc, pages, change, updateSite };
}
