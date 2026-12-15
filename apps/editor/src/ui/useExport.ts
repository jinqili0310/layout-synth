/** Download and Preview of the open page (export/download.ts); Preview brings the site's other pages (siteSources.ts). */
import { useCallback, useRef, useState } from 'react';
import { pageHtml, saveFile, siteHtml } from '../export/download';
import { fileNameFor } from '../export/html';
import type { EditorDoc } from '../model/doc';
import type { DerivedPage } from '../model/page';
import type { Site, SitePage } from '../model/site';
import { openSource, otherSources } from './siteSources';
import { solvePages } from './siteSolver';
import type { LiveLayout } from './useLayout';

export interface PageExport {
  /** Whether Preview is open; `preview` is its HTML once the site is laid out. */
  previewing: boolean;
  preview: string | undefined;
  error: string | undefined;
  openPreview(): void;
  closePreview(): void;
  download(): void;
}

export interface SiteContext {
  site: Site;
  pages: readonly SitePage[];
  load(id: string): EditorDoc | undefined;
}

export function useExport(doc: EditorDoc, derived: DerivedPage, live: LiveLayout, ctx: SiteContext): PageExport {
  const [previewing, setPreviewing] = useState(false);
  const [preview, setPreview] = useState<string | undefined>();
  const [error, setError] = useState<string | undefined>();
  // Each opening has its own number, so a site laid out after Preview was closed (or reopened) is dropped.
  const opening = useRef(0);
  // The live layout is the layout of `drawn`; it is the page's own layout only when nothing is a stand-in.
  const reusable = derived.placeholders.size === 0 && live.state.page === derived.drawn ? live.state.layout : undefined;
  const { site, pages, load } = ctx;
  const start = useCallback(() => openSource(doc, derived.page, site, pages, reusable), [doc, derived.page, site, pages, reusable]);
  const fail = (e: unknown): void => setError(e instanceof Error ? e.message : String(e));
  const openPreview = (): void => {
    const n = ++opening.current;
    setError(undefined);
    setPreview(undefined);
    setPreviewing(true);
    const others = otherSources(doc.id, site, pages, load);
    solvePages(others.map((s) => s.page))
      .then((layouts) => siteHtml(start(), others.map((s, i) => ({ ...s, layout: layouts[i] }))))
      .then((html) => {
        if (n === opening.current) setPreview(html);
      }, (e: unknown) => {
        if (n !== opening.current) return;
        setPreviewing(false);
        fail(e);
      });
  };
  const closePreview = useCallback(() => {
    opening.current++;
    setPreviewing(false);
    setPreview(undefined);
  }, []);
  return {
    previewing,
    preview,
    error,
    openPreview,
    closePreview,
    download: () => {
      setError(undefined);
      pageHtml(start()).then((text) => saveFile(fileNameFor(doc.title), text), fail);
    },
  };
}
