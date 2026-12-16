import { describe, expect, it } from 'vitest';
import { emptyDoc, type EditorDoc } from '../src/model/doc';
import { starterPages } from '../src/model/starter';
import { PageStore, readDoc, type KeyValueStorage } from '../src/model/storage';
import { testPages } from '../src/model/testPages';

/** A Storage with a byte quota that throws the browser's QuotaExceededError when full. */
class FakeStorage implements KeyValueStorage {
  readonly items = new Map<string, string>();
  constructor(private readonly quota = Infinity) {}

  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    let used = 0;
    for (const [k, v] of this.items) if (k !== key) used += (k.length + v.length) * 2;
    if (used + (key.length + value.length) * 2 > this.quota) throw new DOMException('full', 'QuotaExceededError');
    this.items.set(key, value);
  }

  removeItem(key: string): void {
    this.items.delete(key);
  }
}

const withText = (doc: EditorDoc, text: string): EditorDoc => ({ ...doc, blocks: [{ id: 'b', kind: 'text', text }] });

describe('PageStore', () => {
  it('restores the saved pages and the current one', () => {
    const storage = new FakeStorage();
    const store = new PageStore(storage);
    store.save(withText(emptyDoc('one', 'One'), 'first'));
    store.save(withText(emptyDoc('two', 'Two'), 'second'));
    const reopened = new PageStore(storage);
    expect(reopened.index()).toEqual({ current: 'two', pages: [{ id: 'one', title: 'One', blocks: 1 }, { id: 'two', title: 'Two', blocks: 1 }] });
    expect(reopened.load('one')).toEqual(withText(emptyDoc('one', 'One'), 'first'));
  });

  it('reports a full storage instead of losing the page silently, and keeps the last saved version', () => {
    const storage = new FakeStorage(4000);
    const store = new PageStore(storage);
    const small = withText(emptyDoc('p', 'P'), 'short');
    expect(store.save(small).ok).toBe(true);
    const result = store.save(withText(small, 'x'.repeat(5000)));
    expect(result).toMatchObject({ ok: false, reason: 'quota' });
    if (!result.ok) expect(result.message).toMatch(/Not saved/);
    expect(store.load('p')).toEqual(small);
  });

  it('stores the same bytes for the same page, whatever order its fields were set in', () => {
    const full: EditorDoc = {
      ...withText(emptyDoc('p', 'P'), 'hello'), variant: 2, density: 'roomy', composition: 'lively', spacing: { rowGap: 1 },
      theme: 'letter', tones: { start: 'soft' }, styles: { start: { style: 'stacked', order: ['b'] } },
    };
    const reversed = Object.fromEntries(Object.entries(full).reverse()) as unknown as EditorDoc;
    const bytes = (doc: EditorDoc): string | null => {
      const storage = new FakeStorage();
      new PageStore(storage).save(doc);
      return storage.getItem('layout-editor:page:p');
    };
    expect(bytes(reversed)).toBe(bytes(full));
  });

  it('stores a page read back from storage as the same bytes, so undo restores what was stored (every starter and test page)', () => {
    for (const doc of [...starterPages(), ...testPages()]) {
      const storage = new FakeStorage();
      const store = new PageStore(storage);
      store.save(doc);
      const first = storage.getItem(`layout-editor:page:${doc.id}`);
      const loaded = store.load(doc.id);
      expect(loaded, doc.id).toBeDefined();
      if (loaded) store.save(loaded);
      expect(storage.getItem(`layout-editor:page:${doc.id}`), doc.id).toBe(first);
    }
  });

  it('forgets a deleted page and moves the current page to another', () => {
    const store = new PageStore(new FakeStorage());
    store.save(emptyDoc('a', 'A'));
    store.save(emptyDoc('b', 'B'));
    expect(store.remove('b')).toEqual({ current: 'a', pages: [{ id: 'a', title: 'A', blocks: 0 }] });
    expect(store.load('b')).toBeUndefined();
  });

  it('puts the pages in a given order, the ones it does not name after them as they were', () => {
    const store = new PageStore(new FakeStorage());
    for (const id of ['a', 'b', 'c', 'd']) store.save(emptyDoc(id, id));
    store.setOrder(['c', 'a']);
    expect(store.index().pages.map((p) => p.id)).toEqual(['c', 'a', 'b', 'd']);
    expect(store.index().current).toBe('d');
  });

  it('reads corrupt or foreign values as absent', () => {
    const storage = new FakeStorage();
    storage.setItem('layout-editor:page:x', '{not json');
    expect(new PageStore(storage).load('x')).toBeUndefined();
    expect(readDoc({ id: 'x', title: 'X', heuristic: { kind: 'modular', ratio: 'huge' }, blocks: [] })).toBeUndefined();
    expect(readDoc({ id: 'x', title: 'X', heuristic: { kind: 'golden' }, blocks: [{ id: 'b', kind: 'video' }] })).toBeUndefined();
  });

  it('gives a repeated block id a fresh one, keeping the order and the first block its id', () => {
    const text = (id: string, t: string) => ({ id, kind: 'text', text: t });
    const doc = readDoc({ id: 'x', title: 'X', heuristic: { kind: 'golden' }, blocks: [text('a', '1'), text('b', '2'), text('a', '3'), text('b', '4')] });
    const ids = doc?.blocks.map((b) => b.id) ?? [];
    expect(doc?.blocks.map((b) => (b.kind === 'text' ? b.text : ''))).toEqual(['1', '2', '3', '4']);
    expect(ids.slice(0, 2)).toEqual(['a', 'b']);
    expect(new Set(ids).size).toBe(4);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
  });
});
