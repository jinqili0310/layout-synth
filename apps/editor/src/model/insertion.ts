/** Where the next block goes: before or after a block, or at the end of the page. */
import type { EditorDoc } from './doc';
import { blockName } from './labels';

export interface Insertion {
  id: string;
  where: 'before' | 'after';
  /** The new block asks to sit beside this one (SPEC 2.6, set by "+" on its right edge). */
  beside?: boolean;
}

/** The index a new block is inserted at: the explicit insertion point, else after the selection, else the end. */
export function insertionIndex(doc: EditorDoc, insertion: Insertion | undefined, selectedId: string | undefined): number {
  if (insertion) {
    const i = doc.blocks.findIndex((b) => b.id === insertion.id);
    if (i >= 0) return insertion.where === 'before' ? i : i + 1;
  }
  const s = selectedId === undefined ? -1 : doc.blocks.findIndex((b) => b.id === selectedId);
  return s >= 0 ? s + 1 : doc.blocks.length;
}

/** "under Heading "Prices"", as the Add tab's hint says where the next block goes. */
export function insertionHint(doc: EditorDoc, index: number, beside = false): string {
  if (doc.blocks.length === 0) return 'as the first block of the page';
  const above = doc.blocks[index - 1];
  if (beside && above) return `beside ${blockName(above)}`;
  if (above) return `under ${blockName(above)}`;
  const below = doc.blocks[index];
  return below ? `above ${blockName(below)}` : 'at the end of the page';
}
