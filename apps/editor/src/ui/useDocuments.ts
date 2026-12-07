/**
 * The open document and the list of saved pages. Edits apply at once; saving to localStorage follows after a
 * short pause (and when the tab is hidden), and a failed save is reported, never dropped silently.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { newId } from '../ids';
import { deleteLocalImages } from '../io/localImages';
import { emptyDoc, type EditorDoc } from '../model/doc';
import { sampleDoc } from '../model/samples';
import { PageStore, type KeyValueStorage, type PageSummary } from '../model/storage';

const SAVE_DELAY_MS = 300;

export type SaveState = { status: 'saved' | 'pending' } | { status: 'failed'; message: string };

export interface Documents {
  doc: EditorDoc;
  pages: PageSummary[];
  save: SaveState;
  change(update: (doc: EditorDoc) => EditorDoc): void;
  open(id: string): void;
  create(doc?: EditorDoc): void;
  remove(id: string): void;
}

function firstDoc(store: PageStore): EditorDoc {
  const index = store.index();
  const current = index.current ?? index.pages[0]?.id;
  const loaded = current ? store.load(current) : undefined;
  if (loaded) return loaded;
  return sampleDoc(newId('p'));
}

export function useDocuments(storage: KeyValueStorage): Documents {
  const store = useMemo(() => new PageStore(storage), [storage]);
  const [doc, setDocState] = useState<EditorDoc>(() => firstDoc(store));
  const docRef = useRef(doc);
  const setDoc = useCallback((next: EditorDoc) => {
    docRef.current = next;
    setDocState(next);
  }, []);
  const [pages, setPages] = useState<PageSummary[]>(() => store.index().pages);
  const [save, setSave] = useState<SaveState>({ status: 'saved' });
  const unsaved = useRef<EditorDoc | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const pending = unsaved.current;
    if (!pending) return;
    unsaved.current = undefined;
    const result = store.save(pending);
    setSave(result.ok ? { status: 'saved' } : { status: 'failed', message: result.message });
    setPages(store.index().pages);
  }, [store]);

  const schedule = useCallback((next: EditorDoc) => {
    unsaved.current = next;
    setSave({ status: 'pending' });
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DELAY_MS);
  }, [flush]);

  useEffect(() => {
    if (store.load(docRef.current.id)) return;
    unsaved.current = docRef.current;
    flush();
  }, [flush, store]);

  useEffect(() => {
    const onHide = (): void => flush();
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onHide);
      flush();
    };
  }, [flush]);

  const change = useCallback((update: (doc: EditorDoc) => EditorDoc) => {
    const next = update(docRef.current);
    if (next === docRef.current) return;
    setDoc(next);
    schedule(next);
  }, [schedule, setDoc]);

  const open = useCallback((id: string) => {
    flush();
    const loaded = store.load(id);
    if (!loaded) {
      setSave({ status: 'failed', message: 'That page could not be read from storage.' });
      return;
    }
    store.setCurrent(id);
    setDoc(loaded);
  }, [flush, setDoc, store]);

  const create = useCallback((next?: EditorDoc) => {
    flush();
    const created = next ?? emptyDoc(newId('p'), 'Untitled');
    setDoc(created);
    unsaved.current = created;
    flush();
  }, [flush, setDoc]);

  const remove = useCallback((id: string) => {
    if (unsaved.current?.id === id) unsaved.current = undefined;
    const gone = store.load(id);
    const index = store.remove(id);
    setPages(index.pages);
    if (gone) void deleteLocalImages(gone.blocks.flatMap((b) => (b.kind === 'image' ? [b.src] : []))).catch(() => undefined);
    if (id !== docRef.current.id) return;
    const nextId = index.current;
    const loaded = nextId ? store.load(nextId) : undefined;
    if (loaded) {
      store.setCurrent(loaded.id);
      setDoc(loaded);
    } else create();
  }, [create, setDoc, store]);

  return { doc, pages, save, change, open, create, remove };
}
