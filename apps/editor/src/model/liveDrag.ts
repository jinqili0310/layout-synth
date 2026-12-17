/**
 * What a drag on the canvas would do, as one value (docs/editor/grid.md, "Live drag"): moving a block onto a
 * legal target or, in the page outline, to another place in the order, adding a palette block there, resizing a block to a span, setting the spacing steps of a gap, or any
 * candidate page (`doc`, for a picker of layouts).
 * The live preview solves `docAfterGesture` while the drag goes on, and letting go commits the same function, so
 * the committed page is the last previewed one. `gestureKey` is what the preview compares to decide whether the
 * prospective target or snap has changed: only then is the page solved again.
 */
import type { DocBlock, EditorDoc } from './doc';
import { besideDrop, type DropTarget } from './dropJudge';
import { insertBlocks, replaceBlock } from './edits';
import { placeBeside, setSpan } from './hints';
import { insertionIndex } from './insertion';
import { docAfterDrop, moveTo } from './moveDrop';
import { withSteps, type Steps } from './spacing';

export type Gesture =
  | { kind: 'move'; id: string; target: DropTarget }
  /** The block is made once when the drag starts, so the preview and the drop add the very same block. */
  | { kind: 'add'; block: DocBlock; target: DropTarget }
  | { kind: 'resize'; id: string; span: number }
  /** A block moved in the page outline to just before the block now at `slot` (or last), as `moveTo` does. */
  | { kind: 'slot'; id: string; slot: number }
  | { kind: 'gap'; steps: Steps }
  /** Any candidate page (a layout picker's option, say), named by `key`: shown live, then committed or not. */
  | { kind: 'doc'; key: string; doc: EditorDoc };

/** Two gestures with the same key give the same page: the target with its snapped split, the span, the steps. */
export function gestureKey(g: Gesture): string {
  switch (g.kind) {
    case 'move': return `move:${g.id}:${JSON.stringify(g.target)}`;
    case 'add': return `add:${g.block.id}:${JSON.stringify(g.target)}`;
    case 'resize': return `resize:${g.id}:${g.span}`;
    case 'slot': return `slot:${g.id}:${g.slot}`;
    case 'gap': return `gap:${JSON.stringify(g.steps)}`;
    case 'doc': return `doc:${g.key}`;
  }
}

/** The page after an add onto `target`: beside the block there, or in the order slot of the target. */
export function docAfterAdd(doc: EditorDoc, block: DocBlock, target: DropTarget): EditorDoc {
  const beside = besideDrop(target);
  if (beside) return placeBeside(doc, block, beside);
  const outcome = insertBlocks(doc, insertionIndex(doc, target, undefined), [block]);
  return outcome.ok ? outcome.doc : doc;
}

/** The page after a resize: the block's span hint (SPEC 2.6); the solver still decides the width. */
export function docAfterResize(doc: EditorDoc, id: string, span: number): EditorDoc {
  const block = doc.blocks.find((b) => b.id === id);
  return block ? replaceBlock(doc, setSpan(block, span)) : doc;
}

/** The document the gesture gives: the one function both the live preview and the commit use. */
export function docAfterGesture(doc: EditorDoc, g: Gesture): EditorDoc {
  switch (g.kind) {
    case 'move': return docAfterDrop(doc, g.id, g.target);
    case 'add': return docAfterAdd(doc, g.block, g.target);
    case 'resize': return docAfterResize(doc, g.id, g.span);
    case 'slot': return moveTo(doc, g.id, g.slot);
    case 'gap': return withSteps(doc, g.steps);
    case 'doc': return g.doc;
  }
}
