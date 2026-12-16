/**
 * The open document and the list of saved pages. Edits apply at once; saving to localStorage follows after a
 * short pause (and when the tab is hidden), and a failed save is reported, never dropped silently. Edits to the
 * open page, to the state kept beside it (`Aux`: the site) and the titles of other pages can be undone and redone,
 * each edit one step, as can adding and removing a set of pages; switching pages starts a new history.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { newId } from '../ids';
import { deleteLocalImages } from '../io/localImages';
import { emptyDoc, type EditorDoc } from '../model/doc';
import { emptyHistory, record, redo as redoStep, undo as undoStep, type History } from '../model/history';
import { PageStore, type KeyValueStorage, type PageSummary } from '../model/storage';

const SAVE_DELAY_MS = 300;

/** State outside the page that is undone with it (the site, useSite.ts), read and written by reference. */
export interface Aux<A> {
  read(): A;
  write(value: A): void;
}

/** Which of these pages are stored, and as what (a page not in `present` is not stored), and the page order. */
interface PageSet {
  ids: readonly string[];
  present: readonly EditorDoc[];
  order?: readonly string[];
}

/**
 * One undo step: the page and the aux state before an edit, the titles of other pages it renamed, and the pages
 * it added (none of them stored before).
 */
interface Snapshot<A> {
  doc: EditorDoc;
  aux: A;
  titles?: Readonly<Record<string, string>>;
  pageSet?: PageSet;
}

export interface PageChange<A> {
  added: readonly EditorDoc[];
  removed: readonly string[];
  open?: string;
  /** The page order after the change; unnamed pages follow. */
  order?: readonly string[];
  /** Opens `open` even when the open page stays. */
  switchTo?: boolean;
  site(aux: A): A;
}

export type SaveState = { status: 'saved' | 'pending' } | { status: 'failed'; message: string };

export interface Documents<A = unknown> {
  doc: EditorDoc;
  pages: PageSummary[];
  save: SaveState;
  /** Applies an edit; edits with the same `coalesce` key in quick succession are undone together. */
  change(update: (doc: EditorDoc) => EditorDoc, coalesce?: string): void;
  /** Applies an edit to the page and the aux state together, as one undo step. */
  changeWith(update: (doc: EditorDoc, aux: A) => { doc: EditorDoc; aux: A }, coalesce?: string): void;
  undo(): void;
  redo(): void;
  canUndo: boolean;
  canRedo: boolean;
  open(id: string): void;
  create(doc?: EditorDoc): void;
  remove(id: string): void;
  /** Renames a page, open or not; an undo step either way. */
  rename(id: string, title: string): void;
  /**
   * Stores new pages without opening them, removes others, and updates the aux state with them: one undo step.
   * When the open page is removed (or `switchTo` is set), `open` is opened instead.
   */
  replacePages(change: PageChange<A>): void;
  store: PageStore;
}

/** The open page, else the first stored one, else the page an empty store opens (`fallback`). */
function firstDoc(store: PageStore, fallback: () => EditorDoc): EditorDoc {
  const index = store.index();
  const current = index.current ?? index.pages[0]?.id;
  const loaded = current ? store.load(current) : undefined;
  return loaded ?? fallback();
}

function titlesOf(store: PageStore, ids: readonly string[]): Record<string, string> {
  const pages = store.index().pages;
  return Object.fromEntries(ids.map((id) => [id, pages.find((p) => p.id === id)?.title ?? '']));
}

export function useDocuments<A>(storage: KeyValueStorage, aux: Aux<A>, fallback: () => EditorDoc): Documents<A> {
  const store = useMemo(() => new PageStore(storage), [storage]);
  const [doc, setDocState] = useState<EditorDoc>(() => firstDoc(store, fallback));
  const docRef = useRef(doc);
  const setDoc = useCallback((next: EditorDoc) => {
    docRef.current = next;
    setDocState(next);
  }, []);
  const [pages, setPages] = useState<PageSummary[]>(() => store.index().pages);
  const [save, setSave] = useState<SaveState>({ status: 'saved' });
  const [history, setHistoryState] = useState<History<Snapshot<A>>>(emptyHistory);
  const historyRef = useRef(history);
  const setHistory = useCallback((next: History<Snapshot<A>>) => {
    historyRef.current = next;
    setHistoryState(next);
  }, []);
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

  const changeWith = useCallback((update: (doc: EditorDoc, aux: A) => { doc: EditorDoc; aux: A }, coalesce?: string) => {
    const before = docRef.current;
    const auxBefore = aux.read();
    const next = update(before, auxBefore);
    if (next.doc === before && next.aux === auxBefore) return;
    setHistory(record(historyRef.current, { doc: before, aux: auxBefore }, coalesce, performance.now()));
    if (next.doc !== before) {
      setDoc(next.doc);
      schedule(next.doc);
    }
    if (next.aux !== auxBefore) aux.write(next.aux);
  }, [aux, schedule, setDoc, setHistory]);
  const change = useCallback((update: (doc: EditorDoc) => EditorDoc, coalesce?: string) => {
    changeWith((doc, a) => ({ doc: update(doc), aux: a }), coalesce);
  }, [changeWith]);

  const retitle = useCallback((titles: Readonly<Record<string, string>>) => {
    for (const [id, title] of Object.entries(titles)) {
      const result = store.retitle(id, title);
      if (result && !result.ok) setSave({ status: 'failed', message: result.message });
    }
    setPages(store.index().pages);
  }, [store]);

  const putPages = useCallback((set: PageSet) => {
    for (const id of set.ids) {
      const doc = set.present.find((d) => d.id === id);
      const result = doc ? store.save(doc) : (store.remove(id), undefined);
      if (result && !result.ok) setSave({ status: 'failed', message: result.message });
    }
    if (set.order) store.setOrder(set.order);
    store.setCurrent(docRef.current.id);
    setPages(store.index().pages);
  }, [store]);

  const snapshotNow = useCallback((target: Snapshot<A>): Snapshot<A> => {
    const ids = Object.keys(target.titles ?? {});
    const current: Snapshot<A> = { doc: docRef.current, aux: aux.read(), ...(ids.length > 0 ? { titles: titlesOf(store, ids) } : {}) };
    if (!target.pageSet) return current;
    const present = target.pageSet.ids.flatMap((id) => store.load(id) ?? []);
    return { ...current, pageSet: { ids: target.pageSet.ids, present, order: store.index().pages.map((p) => p.id) } };
  }, [aux, store]);

  const step = useCallback((back: boolean) => {
    const h = historyRef.current;
    const target = back ? h.past[h.past.length - 1] : h.future[0];
    if (!target) return;
    flush();
    const current = snapshotNow(target);
    const result = back ? undoStep(h, current) : redoStep(h, current);
    if (!result) return;
    setHistory(result.history);
    const { doc: restored, aux: auxBack, titles } = result.value;
    if (restored !== docRef.current) {
      setDoc(restored);
      schedule(restored);
    }
    if (auxBack !== current.aux) aux.write(auxBack);
    if (titles) retitle(titles);
    if (result.value.pageSet) putPages(result.value.pageSet);
  }, [aux, flush, putPages, retitle, schedule, setDoc, setHistory, snapshotNow]);
  const undo = useCallback(() => step(true), [step]);
  const redo = useCallback(() => step(false), [step]);

  const open = useCallback((id: string) => {
    flush();
    const loaded = store.load(id);
    if (!loaded) {
      setSave({ status: 'failed', message: 'That page could not be read from storage.' });
      return;
    }
    store.setCurrent(id);
    setHistory(emptyHistory());
    setDoc(loaded);
  }, [flush, setDoc, setHistory, store]);

  const create = useCallback((next?: EditorDoc) => {
    flush();
    const created = next ?? emptyDoc(newId('p'), 'Untitled');
    setHistory(emptyHistory());
    setDoc(created);
    unsaved.current = created;
    flush();
  }, [flush, setDoc, setHistory]);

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
      setHistory(emptyHistory());
      setDoc(loaded);
    } else create();
  }, [create, setDoc, setHistory, store]);

  const rename = useCallback((id: string, title: string) => {
    if (id === docRef.current.id) {
      change((d) => ({ ...d, title }), 'title');
      return;
    }
    const before = titlesOf(store, [id]);
    if (before[id] === title || !store.load(id)) return;
    setHistory(record(historyRef.current, { doc: docRef.current, aux: aux.read(), titles: before }, `title:${id}`, performance.now()));
    retitle({ [id]: title });
  }, [aux, change, retitle, setHistory, store]);

  const replacePages = useCallback(({ added, removed, open: next, order: after, switchTo, site }: PageChange<A>) => {
    const was = aux.read();
    if (added.length === 0 && removed.length === 0 && site(was) === was) return;
    flush();
    const ids = [...new Set([...added.map((d) => d.id), ...removed])];
    const order = store.index().pages.map((p) => p.id);
    const before: Snapshot<A> = { doc: docRef.current, aux: aux.read(), pageSet: { ids, present: removed.flatMap((id) => store.load(id) ?? []), order } };
    setHistory(record(historyRef.current, before, undefined, performance.now()));
    const opened = switchTo || removed.includes(docRef.current.id) ? added.find((d) => d.id === next) ?? (next ? store.load(next) : undefined) : undefined;
    if (opened) setDoc(opened);
    putPages({ ids, present: added, ...(after ? { order: after } : {}) });
    aux.write(site(before.aux));
  }, [aux, flush, putPages, setDoc, setHistory, store]);

  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;
  return { doc, pages, save, change, changeWith, undo, redo, canUndo, canRedo, open, create, remove, rename, replacePages, store };
}
