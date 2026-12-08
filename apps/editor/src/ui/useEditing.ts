/**
 * Selection, inline editing and block edits on the canvas: which block is selected, which one is being typed
 * into, where the next block goes, and the edits the toolbar, keyboard and palette make.
 */
import { useCallback, useMemo, useState } from 'react';
import { newId } from '../ids';
import { defaultComposite } from '../model/compositeDoc';
import { emptyBlock, isTypedBlock, type DocBlock, type EditorDoc } from '../model/doc';
import { insertBlocks, moveBlock, removeBlock, replaceBlock, type EditOutcome } from '../model/edits';
import { insertionIndex, type Insertion } from '../model/insertion';
import type { AddKind } from '../model/labels';

type Change = (update: (doc: EditorDoc) => EditorDoc, coalesce?: string) => void;

export interface BlockEdits {
  change(block: DocBlock): void;
  remove(id: string, editPrevious?: boolean): void;
  move(id: string, delta: number): void;
  /** Moves a block so that it ends up just before the block now at `slot` (or last when slot is the length). */
  moveToSlot(id: string, slot: number): void;
  duplicate(id: string): void;
  add(kind: AddKind, slot?: number): void;
  insertAfter(id: string, kind: AddKind): void;
}

export interface Editing {
  selectedId: string | undefined;
  editingId: string | undefined;
  insertion: Insertion | undefined;
  notice: string | undefined;
  select(id: string | undefined): void;
  edit(id: string | undefined): void;
  setInsertion(insertion: Insertion | undefined): void;
  edits: BlockEdits;
}

export function newBlock(kind: AddKind): DocBlock {
  const id = newId('b');
  if (kind === 'image') return { id, kind: 'image', src: '', aspect: [16, 9] };
  if (kind === 'text' || kind === 'h1' || kind === 'h2' || kind === 'h3') return emptyBlock(id, kind);
  if (kind === 'bulleted' || kind === 'numbered') return defaultComposite(id, 'list', kind);
  return defaultComposite(id, kind);
}

const isTyped = isTypedBlock;

function useInsert(change: Change, onDone: (block: DocBlock) => void, setNotice: (n: string | undefined) => void) {
  return useCallback((slot: (doc: EditorDoc) => number, block: DocBlock) => {
    let outcome: EditOutcome | undefined;
    change((doc) => {
      outcome = insertBlocks(doc, slot(doc), [block]);
      return outcome.ok ? outcome.doc : doc;
    });
    if (outcome && !outcome.ok) {
      setNotice(outcome.message);
      return;
    }
    setNotice(undefined);
    onDone(block);
  }, [change, onDone, setNotice]);
}

function indexOf(doc: EditorDoc, id: string): number {
  return doc.blocks.findIndex((b) => b.id === id);
}

export function useEditing(doc: EditorDoc, change: Change): Editing {
  const [selectedId, setSelectedId] = useState<string | undefined>();
  const [editingId, setEditingId] = useState<string | undefined>();
  const [insertion, setInsertion] = useState<Insertion | undefined>();
  const [notice, setNotice] = useState<string | undefined>();

  const select = useCallback((id: string | undefined) => {
    setSelectedId(id);
    setInsertion(undefined);
    setEditingId((current) => (current === id ? current : undefined));
  }, []);
  const edit = useCallback((id: string | undefined) => {
    if (id !== undefined) setSelectedId(id);
    setInsertion(undefined);
    setEditingId(id);
  }, []);
  const placed = useCallback((block: DocBlock) => (isTyped(block) ? edit(block.id) : select(block.id)), [edit, select]);
  const insert = useInsert(change, placed, setNotice);
  const edits = useBlockEdits(doc, change, { insert, select, edit, insertion, selectedId, setNotice });
  return { selectedId, editingId, insertion, notice, select, edit, setInsertion, edits };
}

interface EditDeps {
  insert(slot: (doc: EditorDoc) => number, block: DocBlock): void;
  select(id: string | undefined): void;
  edit(id: string | undefined): void;
  insertion: Insertion | undefined;
  selectedId: string | undefined;
  setNotice(notice: string | undefined): void;
}

function useBlockEdits(doc: EditorDoc, change: Change, deps: EditDeps): BlockEdits {
  const { insert, select, edit, insertion, selectedId, setNotice } = deps;
  const remove = useCallback((id: string, editPrevious = false) => {
    const i = indexOf(doc, id);
    const neighbour = doc.blocks[i - 1] ?? doc.blocks[i + 1];
    change((d) => removeBlock(d, id));
    setNotice(undefined);
    if (editPrevious && isTyped(neighbour) && neighbour) edit(neighbour.id);
    else select(neighbour?.id);
  }, [change, doc, edit, select, setNotice]);

  return useMemo<BlockEdits>(() => ({
    change: (block) => change((d) => replaceBlock(d, block), `block:${block.id}`),
    remove,
    move: (id, delta) => change((d) => {
      const i = indexOf(d, id);
      return i < 0 ? d : moveBlock(d, i, i + delta);
    }),
    moveToSlot: (id, slot) => change((d) => {
      const from = indexOf(d, id);
      const to = Math.min(slot, d.blocks.length);
      return from < 0 ? d : moveBlock(d, from, to > from ? to - 1 : to);
    }),
    duplicate: (id) => {
      const block = doc.blocks.find((b) => b.id === id);
      if (block) insert((d) => indexOf(d, id) + 1, { ...block, id: newId('b') });
    },
    add: (kind, slot) => insert((d) => slot ?? insertionIndex(d, insertion, selectedId), newBlock(kind)),
    insertAfter: (id, kind) => insert((d) => indexOf(d, id) + 1, newBlock(kind)),
  }), [change, doc, insert, insertion, remove, selectedId]);
}
