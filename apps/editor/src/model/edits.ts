/** Document edits as pure functions; each returns a new document, or the reason the edit is refused. */
import { DEFAULT_PACK } from '../theme/packs';
import { spacingProblems, type Composition, type Density, type Heuristic } from '@layout-synth/layout';
import type { DocBlock, EditorDoc } from './doc';
import { LIMITS } from './limits';

export type EditOutcome = { ok: true; doc: EditorDoc } | { ok: false; message: string };

export function insertBlocks(doc: EditorDoc, index: number, blocks: readonly DocBlock[]): EditOutcome {
  if (doc.blocks.length + blocks.length > LIMITS.maxBlocks) {
    return { ok: false, message: `A page can have at most ${LIMITS.maxBlocks} blocks; this one has ${doc.blocks.length}.` };
  }
  const at = Math.max(0, Math.min(index, doc.blocks.length));
  return { ok: true, doc: { ...doc, blocks: [...doc.blocks.slice(0, at), ...blocks, ...doc.blocks.slice(at)] } };
}

export function replaceBlock(doc: EditorDoc, block: DocBlock): EditorDoc {
  return { ...doc, blocks: doc.blocks.map((b) => (b.id === block.id ? block : b)) };
}

export function removeBlock(doc: EditorDoc, id: string): EditorDoc {
  return { ...doc, blocks: doc.blocks.filter((b) => b.id !== id) };
}

/** Moves the block at `from` so that it ends up at index `to`. */
export function moveBlock(doc: EditorDoc, from: number, to: number): EditorDoc {
  const block = doc.blocks[from];
  if (!block || from === to || to < 0 || to >= doc.blocks.length) return doc;
  const rest = doc.blocks.filter((_, i) => i !== from);
  return { ...doc, blocks: [...rest.slice(0, to), block, ...rest.slice(to)] };
}

/** Custom spacing steps the new proportion can't take are dropped, back to the density preset. */
export function setHeuristic(doc: EditorDoc, heuristic: Heuristic): EditorDoc {
  const next = { ...doc, heuristic };
  if (!next.spacing || spacingProblems(heuristic, next.density, next.spacing).length === 0) return next;
  const { spacing: _dropped, ...rest } = next;
  return rest;
}

/** Normal is stored as no density at all (SPEC 2.1); a preset replaces any custom per-role steps. */
export function setDensity(doc: EditorDoc, density: Density): EditorDoc {
  const { density: _old, spacing: _custom, ...rest } = doc;
  return density === 'normal' ? rest : { ...rest, density };
}

/** How the page is composed (SPEC 2.8); calm is not stored, so older docs' bytes do not change. */
export function setComposition(doc: EditorDoc, composition: Composition): EditorDoc {
  const { composition: _old, ...rest } = doc;
  return composition === 'calm' ? rest : { ...rest, composition };
}

/**
 * The theme pack (docs/editor/themes.md); Classic is not stored, so older docs' bytes do not change. A stored theme
 * keeps its place among the keys, so going back to a Look gives back the same bytes.
 */
export function setTheme(doc: EditorDoc, id: string): EditorDoc {
  const { theme: _old, ...rest } = doc;
  return id === DEFAULT_PACK ? rest : { ...doc, theme: id };
}

/** Drops keys whose value is undefined, which the page schema would reject as unknown fields. */
export function withoutUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}
