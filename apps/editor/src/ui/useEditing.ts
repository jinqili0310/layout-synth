/**
 * Selection, inline editing and block edits on the canvas: which block is selected, which one is being typed
 * into, where the next block goes, and the edits the toolbar, keyboard and palette make.
 */
import { useCallback, useMemo, useState } from 'react';
import { newId } from '../ids';
import { blockOfKind } from '../model/convertBuild';
import { isTypedBlock, type DocBlock, type EditorDoc } from '../model/doc';
import { insertBlocks, moveBlock, removeBlock, replaceBlock, type EditOutcome } from '../model/edits';
import type { StepId } from '../model/firstSteps';
import { placeBeside, setBeside, type BesideDrop } from '../model/hints';
import { insertionIndex, type Insertion } from '../model/insertion';
import type { AddKind } from '../model/labels';

type Change = (update: (doc: EditorDoc) => EditorDoc, coalesce?: string) => void;
/** Called when an edit completes a "First steps" item. */
export type OnStep = (step: StepId) => void;

export interface BlockEdits {
  change(block: DocBlock): void;
  /** Replaces a block with its conversion to another kind: always its own undo step, and leaves inline editing. */
  convert(block: DocBlock): void;
  remove(id: string, editPrevious?: boolean): void;
  move(id: string, delta: number): void;
  /**
   * Moves a block so that it ends up just before the block now at `slot` (or last when slot is the length).
   * With `ownRow` (a drop above or below a block on the canvas) it also stops asking to sit beside its neighbour.
   */
  moveToSlot(id: string, slot: number, ownRow?: boolean): void;
  duplicate(id: string): void;
  add(kind: AddKind, slot?: number): void;
  /** Drops a block (moved, or new from the palette) beside another, with the span hints of the snapped split. */
  moveBeside(id: string, drop: BesideDrop): void;
  addBeside(kind: AddKind, drop: BesideDrop): void;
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
  return blockOfKind(newId('b'), kind);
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

export function useEditing(doc: EditorDoc, change: Change, onStep: OnStep = () => undefined): Editing {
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
  const edits = useBlockEdits(doc, change, { insert, select, edit, insertion, selectedId, setNotice, onStep });
  return { selectedId, editingId, insertion, notice, select, edit, setInsertion, edits };
}

interface EditDeps {
  insert(slot: (doc: EditorDoc) => number, block: DocBlock): void;
  select(id: string | undefined): void;
  edit(id: string | undefined): void;
  insertion: Insertion | undefined;
  selectedId: string | undefined;
  setNotice(notice: string | undefined): void;
  onStep: OnStep;
}

/** Which "First steps" items replacing `before` with `after` completes. */
function stepsOf(before: DocBlock | undefined, after: DocBlock): StepId[] {
  if (!before || before.kind === 'heading' || after.kind === 'heading') return [];
  const steps: StepId[] = [];
  if (after.beside && !before.beside) steps.push('beside');
  if (after.span !== before.span && after.span !== undefined) steps.push('resize');
  return steps;
}

function moveBy(d: EditorDoc, id: string, delta: number): EditorDoc {
  const i = indexOf(d, id);
  return i < 0 ? d : moveBlock(d, i, i + delta);
}

function moveTo(d: EditorDoc, id: string, slot: number, ownRow = false): EditorDoc {
  const from = indexOf(d, id);
  const to = Math.min(slot, d.blocks.length);
  if (from < 0) return d;
  const moved = moveBlock(d, from, to > from ? to - 1 : to);
  return ownRow ? { ...moved, blocks: moved.blocks.map((b) => (b.id === id && 'beside' in b && b.beside ? setBeside(b, false) : b)) } : moved;
}

/** The block the palette adds: beside the insertion point's block when "+" on its right edge chose it. */
function addedBlock(kind: AddKind, insertion: Insertion | undefined, slot: number | undefined): { block: DocBlock; beside: boolean } {
  const beside = slot === undefined && insertion?.beside === true && insertion.where === 'after' && kind !== 'h1' && kind !== 'h2' && kind !== 'h3';
  return { block: beside ? setBeside(newBlock(kind), true) : newBlock(kind), beside };
}

function useBlockEdits(doc: EditorDoc, change: Change, deps: EditDeps): BlockEdits {
  const { insert, select, edit, insertion, selectedId, setNotice, onStep } = deps;
  const remove = useCallback((id: string, editPrevious = false) => {
    const i = indexOf(doc, id);
    const neighbour = doc.blocks[i - 1] ?? doc.blocks[i + 1];
    change((d) => removeBlock(d, id));
    setNotice(undefined);
    if (editPrevious && isTyped(neighbour) && neighbour) edit(neighbour.id);
    else select(neighbour?.id);
  }, [change, doc, edit, select, setNotice]);

  return useMemo<BlockEdits>(() => ({
    change: (block) => {
      stepsOf(doc.blocks.find((b) => b.id === block.id), block).forEach(onStep);
      change((d) => replaceBlock(d, block), `block:${block.id}`);
    },
    convert: (block) => {
      change((d) => replaceBlock(d, block));
      select(block.id);
    },
    remove,
    move: (id, delta) => {
      onStep('move');
      change((d) => moveBy(d, id, delta));
    },
    moveToSlot: (id, slot, ownRow) => {
      onStep('move');
      change((d) => moveTo(d, id, slot, ownRow));
    },
    duplicate: (id) => {
      const block = doc.blocks.find((b) => b.id === id);
      if (block) insert((d) => indexOf(d, id) + 1, { ...block, id: newId('b') });
    },
    add: (kind, slot) => {
      const { block, beside } = addedBlock(kind, insertion, slot);
      onStep('add');
      if (beside) onStep('beside');
      insert((d) => slot ?? insertionIndex(d, insertion, selectedId), block);
    },
    moveBeside: (id, drop) => {
      onStep('move');
      onStep('beside');
      change((d) => {
        const block = d.blocks.find((b) => b.id === id);
        return block ? placeBeside(d, block, drop) : d;
      });
    },
    addBeside: (kind, drop) => {
      const block = newBlock(kind);
      const room = insertBlocks(doc, doc.blocks.length, [block]);
      if (!room.ok) {
        setNotice(room.message);
        return;
      }
      onStep('add');
      onStep('beside');
      change((d) => placeBeside(d, block, drop));
      select(block.id);
    },
    insertAfter: (id, kind) => insert((d) => indexOf(d, id) + 1, newBlock(kind)),
  }), [change, doc, insert, insertion, onStep, remove, select, selectedId, setNotice]);
}
