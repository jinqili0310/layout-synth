/** Block edits from the list, with focus following Enter and Backspace the way a Notion-style editor does. */
import { useCallback, useMemo, useState } from 'react';
import { newId } from '../ids';
import { emptyBlock, type DocBlock, type EditorDoc, type NewBlockKind } from '../model/doc';
import { insertBlocks, moveBlock, removeBlock, replaceBlock, type EditOutcome } from '../model/edits';
import type { BlockActions } from './BlockItem';

export interface BlockEditing {
  actions: BlockActions;
  moveTo(from: number, to: number): void;
  append(kind: NewBlockKind | 'image'): void;
  focusId: string | undefined;
  selectedId: string | undefined;
  notice: string | undefined;
  select(id: string | undefined): void;
}

function newBlock(kind: NewBlockKind | 'image'): DocBlock {
  const id = newId('b');
  return kind === 'image' ? { id, kind: 'image', src: '', aspect: [16, 9] } : emptyBlock(id, kind);
}

export function useBlockActions(change: (update: (doc: EditorDoc) => EditorDoc) => void): BlockEditing {
  const [focusId, setFocusId] = useState<string | undefined>();
  const [selectedId, setSelectedId] = useState<string | undefined>();
  const [notice, setNotice] = useState<string | undefined>();

  const insert = useCallback((at: (doc: EditorDoc) => number, block: DocBlock) => {
    let outcome: EditOutcome | undefined;
    change((doc) => {
      outcome = insertBlocks(doc, at(doc), [block]);
      return outcome.ok ? outcome.doc : doc;
    });
    if (outcome && !outcome.ok) {
      setNotice(outcome.message);
      return;
    }
    setNotice(undefined);
    setFocusId(block.id);
    setSelectedId(block.id);
  }, [change]);

  const actions = useMemo<BlockActions>(() => ({
    change: (block) => change((doc) => replaceBlock(doc, block)),
    remove: (id, focusPrevious) => {
      change((doc) => {
        const index = doc.blocks.findIndex((b) => b.id === id);
        const previous = doc.blocks[index - 1];
        if (focusPrevious && previous) setFocusId(previous.id);
        return removeBlock(doc, id);
      });
      setNotice(undefined);
    },
    move: (id, delta) => change((doc) => {
      const index = doc.blocks.findIndex((b) => b.id === id);
      return index < 0 ? doc : moveBlock(doc, index, index + delta);
    }),
    insertAfter: (id, kind) => insert((doc) => doc.blocks.findIndex((b) => b.id === id) + 1, newBlock(kind)),
    select: (id) => setSelectedId(id),
  }), [change, insert]);

  const moveTo = useCallback((from: number, to: number) => change((doc) => moveBlock(doc, from, to)), [change]);
  const append = useCallback((kind: NewBlockKind | 'image') => insert((doc) => doc.blocks.length, newBlock(kind)), [insert]);

  return { actions, moveTo, append, focusId, selectedId, notice, select: setSelectedId };
}
