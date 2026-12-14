/** Download and Preview of the open page (export/download.ts). */
import { useCallback, useState } from 'react';
import { pageHtml, saveFile } from '../export/download';
import { fileNameFor } from '../export/html';
import type { EditorDoc } from '../model/doc';
import type { DerivedPage } from '../model/page';
import { sectionKeys } from '../model/sections';
import type { LiveLayout } from './useLayout';

export interface PageExport {
  preview: string | undefined;
  error: string | undefined;
  openPreview(): void;
  closePreview(): void;
  download(): void;
}

export function useExport(doc: EditorDoc, derived: DerivedPage, live: LiveLayout): PageExport {
  const [preview, setPreview] = useState<string | undefined>();
  const [error, setError] = useState<string | undefined>();
  // The live layout is the layout of `drawn`; it is the page's own layout only when nothing is a stand-in.
  const reusable = derived.placeholders.size === 0 && live.state.page === derived.drawn ? live.state.layout : undefined;
  const html = useCallback(() => {
    const colours = {
      ...(doc.tones ? { sections: Object.fromEntries(sectionKeys(doc.blocks)), tones: doc.tones } : {}),
      ...(doc.theme ? { theme: doc.theme } : {}),
    };
    return pageHtml(doc.title || 'Untitled', derived.page, reusable, colours);
  }, [doc.title, doc.blocks, doc.tones, doc.theme, derived.page, reusable]);
  const fail = (e: unknown): void => setError(e instanceof Error ? e.message : String(e));
  return {
    preview,
    error,
    openPreview: () => {
      setError(undefined);
      html().then(setPreview, fail);
    },
    closePreview: useCallback(() => setPreview(undefined), []),
    download: () => {
      setError(undefined);
      html().then((text) => saveFile(fileNameFor(doc.title), text), fail);
    },
  };
}
