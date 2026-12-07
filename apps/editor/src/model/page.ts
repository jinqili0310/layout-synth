/**
 * The layout page of a document (SPEC 2). Each block is checked on its own with the solver's validator, so a
 * block the solver would reject is left out of the page and its reason shown next to it; the rest of the page
 * still lays out.
 */
import { validatePage, type Block, type Heuristic, type LayoutPage, type PageIssue } from '@layout-synth/layout';
import type { DocBlock, EditorDoc } from './doc';
import { withoutUndefined } from './edits';
import { normalizeText, unsupportedCharacters } from './normalize';

export type BlockStatus =
  | { ok: true; block: Block }
  | { ok: false; empty: boolean; message: string };

export interface DerivedPage {
  page: LayoutPage;
  /** Why a block is not on the page, by block id; empty blocks are listed with `empty` set. */
  problems: ReadonlyMap<string, { empty: boolean; message: string }>;
}

const CHECK_HEURISTIC: Heuristic = { kind: 'golden' };
const statusCache = new WeakMap<DocBlock, BlockStatus>();

/** A friendlier wording of the solver's rules (SPEC 2.4); the solver's own message follows. */
const RULE_HINTS: Readonly<Record<string, string>> = {
  'text.length': 'Too long.',
  'text.word-width': 'A word is too long to fit a column.',
  'image.aspect-range': 'Image shape not supported: images may be from 2:3 (portrait) to 4:1 (panorama).',
  'image.square-crop': 'This portrait image needs a larger crop tolerance to be shown square.',
  'image.crop-tolerance': 'Crop tolerance must be a whole percent from 10 to 50.',
  'block.min-width': 'Minimum width must be a whole number from 0 to 224 px.',
  'block.max-width': 'Maximum width must be a whole number of at least 720 px.',
};

function describe(issues: readonly PageIssue[]): string {
  return issues.map((issue) => {
    const hint = RULE_HINTS[issue.rule];
    return hint ? `${hint} (${issue.message})` : issue.message;
  }).join(' ');
}

function candidate(block: DocBlock): Block | { empty: true } | { unsupported: string[] } {
  if (block.kind === 'image') return block.src === '' ? { empty: true } : withoutUndefined(block);
  const text = normalizeText(block.text);
  if (text === '') return { empty: true };
  const unsupported = unsupportedCharacters(text);
  if (unsupported.length > 0) return { unsupported };
  return withoutUndefined({ ...block, text });
}

function computeStatus(block: DocBlock): BlockStatus {
  const next = candidate(block);
  if ('empty' in next) return { ok: false, empty: true, message: block.kind === 'image' ? 'Choose a picture to place this block.' : 'Empty blocks are not laid out.' };
  if ('unsupported' in next) {
    const list = next.unsupported.map((c) => `"${c}" (U+${(c.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')})`).join(', ');
    return { ok: false, empty: false, message: `The page font only has Latin-1 characters; remove ${list}.` };
  }
  const issues = validatePage({ format: 'layout-page/1', heuristic: CHECK_HEURISTIC, blocks: [next] });
  if (issues.length > 0) return { ok: false, empty: false, message: describe(issues) };
  return { ok: true, block: next };
}

/** The layout block of a document block, or why it has none. Cached per block object (blocks are immutable). */
export function blockStatus(block: DocBlock): BlockStatus {
  let status = statusCache.get(block);
  if (!status) {
    status = computeStatus(block);
    statusCache.set(block, status);
  }
  return status;
}

export function derivePage(doc: EditorDoc): DerivedPage {
  const blocks: Block[] = [];
  const problems = new Map<string, { empty: boolean; message: string }>();
  for (const block of doc.blocks) {
    const status = blockStatus(block);
    if (status.ok) blocks.push(status.block);
    else problems.set(block.id, { empty: status.empty, message: status.message });
  }
  return { page: { format: 'layout-page/1', heuristic: doc.heuristic, blocks }, problems };
}
