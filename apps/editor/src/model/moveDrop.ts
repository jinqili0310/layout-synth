/**
 * The page a move gives: the same functions serve the drop (ui/useEditing.ts) and the reflow preview shown while
 * a target is hovered (ui/useMovePreview.ts), so the preview is the layout the drop will have.
 */
import type { EditorDoc } from './doc';
import type { DropTarget } from './dropJudge';
import { besideDrop } from './dropJudge';
import { moveBlock } from './edits';
import { placeBeside, setBeside } from './hints';
import { insertionIndex } from './insertion';

/** Moves block `id` to order slot `slot` (0 = first); `ownRow` also drops its beside hint. */
export function moveTo(d: EditorDoc, id: string, slot: number, ownRow = false): EditorDoc {
  const from = d.blocks.findIndex((b) => b.id === id);
  const to = Math.min(slot, d.blocks.length);
  if (from < 0) return d;
  const moved = moveBlock(d, from, to > from ? to - 1 : to);
  return ownRow ? { ...moved, blocks: moved.blocks.map((b) => (b.id === id && 'beside' in b && b.beside ? setBeside(b, false) : b)) } : moved;
}

/** The document after block `id` is dropped on `target`. */
export function docAfterDrop(doc: EditorDoc, id: string, target: DropTarget): EditorDoc {
  const beside = besideDrop(target);
  if (!beside) return moveTo(doc, id, insertionIndex(doc, target, undefined), true);
  const block = doc.blocks.find((b) => b.id === id);
  return block ? placeBeside(doc, block, beside) : doc;
}
