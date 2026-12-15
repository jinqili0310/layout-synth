/**
 * The layout page of a document (SPEC 2). Each block is checked on its own with the solver's validator, so a
 * block the solver would reject is left out of the page and its reason shown next to it; the rest of the page
 * still lays out. The canvas lays out `drawn`, where each left-out block is replaced by a valid stand-in of the
 * same kind (placeholder text or a blank picture), so an empty or broken block still has a box to click.
 */
import { validatePage, type Block, type Heuristic, type LayoutPage, type PageIssue } from '@layout-synth/layout';
import type { DocBlock, EditorDoc } from './doc';
import { withoutUndefined } from './edits';
import { normalizeText, unsupportedCharacters } from './normalize';
import { compositeCandidate, compositeTexts, defaultComposite, isEmptyComposite } from './compositeDoc';
import { layoutFonts } from '../theme/fonts';
import { packById } from '../theme/packs';

export type BlockStatus =
  | { ok: true; block: Block }
  | { ok: false; empty: boolean; message: string };

export type Placeholder = 'empty' | 'problem';

export interface DerivedPage {
  /** The blocks that are really on the page: what Download and Preview show. */
  page: LayoutPage;
  /** `page` with a stand-in for every left-out block, in document order: what the canvas lays out. */
  drawn: LayoutPage;
  /** Which blocks of `drawn` are stand-ins, and why. */
  placeholders: ReadonlyMap<string, Placeholder>;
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
  'composite.label': 'A label is too long.',
  'composite.label-width': 'A label is too wide: labels may be at most 9 em wide.',
  'composite.display': 'The big value must be one word of at most 12 characters.',
  'composite.display-width': 'The big value is too wide.',
  'composite.count': 'Too many or too few entries.',
};

function describe(issues: readonly PageIssue[]): string {
  return issues.map((issue) => {
    const hint = RULE_HINTS[issue.rule];
    return hint ? `${hint} (${issue.message})` : issue.message;
  }).join(' ');
}

function candidate(block: DocBlock): Block | { empty: true } | { unsupported: string[] } {
  if (block.kind === 'image') return block.src === '' ? { empty: true } : withoutUndefined(block);
  if (block.kind !== 'text' && block.kind !== 'heading') {
    if (isEmptyComposite(block)) return { empty: true };
    const unsupported = [...new Set(compositeTexts(block).flatMap((t) => unsupportedCharacters(normalizeText(t))))];
    return unsupported.length > 0 ? { unsupported } : compositeCandidate(block);
  }
  const text = normalizeText(block.text);
  if (text === '') return { empty: true };
  const unsupported = unsupportedCharacters(text);
  if (unsupported.length > 0) return { unsupported };
  return withoutUndefined({ ...block, text });
}

function emptyMessage(block: DocBlock): string {
  if (block.kind === 'image') return 'Choose a picture to place this block.';
  return block.kind === 'text' || block.kind === 'heading' ? 'Empty blocks are not laid out.' : 'Fill in this block to show it on the page.';
}

function computeStatus(block: DocBlock): BlockStatus {
  const next = candidate(block);
  if ('empty' in next) return { ok: false, empty: true, message: emptyMessage(block) };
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

/** The placeholder text of an empty block of this kind (Latin-1 only, like all page text). */
export function placeholderText(block: DocBlock): string {
  if (block.kind !== 'heading') return 'Type something';
  return block.level === 1 ? 'Title' : block.level === 2 ? 'Heading' : 'Small heading';
}

/** The `src` of a stand-in picture; the canvas draws it as an empty picture frame. */
export const PLACEHOLDER_SRC = 'placeholder:image';
const PROBLEM_TEXT = "This block can't be shown. Select it to see why.";

const standInCache = new WeakMap<DocBlock, Block>();

/** A stand-in keeps its block's hints, so the canvas places it where the block itself will go. */
function makeStandIn(block: DocBlock, empty: boolean): Block {
  const made = makeBareStandIn(block, empty);
  if (block.kind === 'heading' || made.kind === 'heading') return withoutUndefined({ ...made, variant: block.variant });
  const decor = block.kind === 'image' ? { bleed: block.bleed, slant: block.slant } : {};
  return withoutUndefined({ ...made, beside: block.beside, span: block.span, variant: block.variant, ...decor });
}

function makeBareStandIn(block: DocBlock, empty: boolean): Block {
  if (block.kind === 'image') return { id: block.id, kind: 'image', src: PLACEHOLDER_SRC, aspect: [16, 9] };
  if (block.kind !== 'text' && block.kind !== 'heading') {
    return empty ? compositeCandidate(defaultComposite(block.id, block.kind, block.kind === 'list' ? block.style : undefined)) : { id: block.id, kind: 'text', text: PROBLEM_TEXT };
  }
  const text = empty ? placeholderText(block) : PROBLEM_TEXT;
  return block.kind === 'heading' ? { id: block.id, kind: 'heading', level: block.level, text } : { id: block.id, kind: 'text', text };
}

/** Cached per block object, so an unchanged stand-in is the same object and the worker sees no edit for it. */
function standIn(block: DocBlock, empty: boolean): Block {
  let made = standInCache.get(block);
  if (!made) {
    made = makeStandIn(block, empty);
    standInCache.set(block, made);
  }
  return made;
}

export function derivePage(doc: EditorDoc): DerivedPage {
  const blocks: Block[] = [];
  const drawn: Block[] = [];
  const problems = new Map<string, { empty: boolean; message: string }>();
  const placeholders = new Map<string, Placeholder>();
  for (const block of doc.blocks) {
    const status = blockStatus(block);
    if (status.ok) {
      blocks.push(status.block);
      drawn.push(status.block);
      continue;
    }
    problems.set(block.id, { empty: status.empty, message: status.message });
    placeholders.set(block.id, status.empty ? 'empty' : 'problem');
    drawn.push(standIn(block, status.empty));
  }
  const fonts = layoutFonts(packById(doc.theme));
  const variant = { ...(doc.variant ? { variant: doc.variant } : {}), ...(doc.density ? { density: doc.density } : {}), ...(doc.composition ? { composition: doc.composition } : {}), ...(doc.spacing ? { spacing: doc.spacing } : {}), ...(fonts ? { fonts } : {}) };
  return {
    page: { format: 'layout-page/1', heuristic: doc.heuristic, ...variant, blocks },
    drawn: { format: 'layout-page/1', heuristic: doc.heuristic, ...variant, blocks: drawn },
    placeholders,
    problems,
  };
}
