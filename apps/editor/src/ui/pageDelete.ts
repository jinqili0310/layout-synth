/**
 * Deleting a page from the Tools menu or All pages (docs/editor/buttons.md): when buttons of the site link to it, the
 * question lists them, since their links break (they are flagged, not changed).
 */
import { useCallback } from 'react';
import type { EditorDoc } from '../model/doc';
import { buttonsLinkingTo } from '../model/linkCheck';
import type { SitePage } from '../model/site';

/** The question before deleting `title`, naming the buttons that link to it. */
export function deleteQuestion(title: string, refs: readonly string[]): string {
  const ask = `Delete "${title || 'Untitled'}"?`;
  if (refs.length === 0) return ask;
  const list = refs.length === 1
    ? `This button links to it: ${refs[0]}. Its link will be flagged as broken until you choose again.`
    : `These buttons link to it: ${refs.join(', ')}. Their links will be flagged as broken until you choose again.`;
  return `${ask}\n\n${list}`;
}

interface Deps {
  open: EditorDoc;
  pages: readonly SitePage[];
  load(id: string): EditorDoc | undefined;
  remove(id: string): void;
}

/** Deletes a page after asking: always when `ask`, else only when buttons link to it. */
export function useDeletePage({ open, pages, load, remove }: Deps): (id: string, ask: boolean) => void {
  return useCallback((id: string, ask: boolean) => {
    const others = pages.filter((p) => p.id !== id).flatMap((p) => {
      const doc = p.id === open.id ? open : load(p.id);
      return doc ? [doc] : [];
    });
    const refs = buttonsLinkingTo(id, others);
    const title = pages.find((p) => p.id === id)?.title ?? '';
    if ((ask || refs.length > 0) && !window.confirm(deleteQuestion(title, refs))) return;
    remove(id);
  }, [open, pages, load, remove]);
}
