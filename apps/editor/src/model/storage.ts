/**
 * Pages in localStorage: an index of pages and one key per page. Every write reports whether it was stored, so
 * the UI can say "not saved" instead of losing work silently when the browser's quota is full.
 */
import { isSectionStyle, SPACING_ROLES, spacingProblems, type SpacingOffsets, type SpacingRole } from '@layout-synth/layout';
import { newId } from '../ids';
import { cleanTargets, hasButtonLinks } from './buttonLinks';
import { isDocComposite } from './compositeDoc';
import { cleanHints, VARIANTS } from './hints';
import { HEURISTIC_CHOICES, type DocBlock, type EditorDoc, type SectionTone, type StyleChoice } from './doc';
import { DEFAULT_PACK, isPackId, packById, readSectionColour, type Pack } from '../theme/packs';
import { pictureFor, pictureSrc } from '../theme/pictures';
import { isSiteId } from './site';

/** The part of the Web Storage API the store uses (localStorage, or a fake in tests). */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PageSummary {
  id: string;
  title: string;
  blocks: number;
}

export interface PageIndex {
  current: string | undefined;
  pages: PageSummary[];
}

export type SaveResult = { ok: true; bytes: number } | { ok: false; reason: 'quota' | 'error'; bytes: number; message: string };

const INDEX_KEY = 'layout-editor:index';
const pageKey = (id: string): string => `layout-editor:page:${id}`;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isQuotaError(error: unknown): boolean {
  return error instanceof DOMException && (error.name === 'QuotaExceededError' || error.code === 22);
}

function parse(text: string | null): unknown {
  if (text === null) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function isBlock(value: unknown): value is DocBlock {
  if (!isRecord(value) || typeof value.id !== 'string') return false;
  if (value.kind === 'text') return typeof value.text === 'string';
  if (value.kind === 'heading') return typeof value.text === 'string' && (value.level === 1 || value.level === 2 || value.level === 3);
  if (value.kind !== 'image') return isDocComposite(value);
  return typeof value.src === 'string' && Array.isArray(value.aspect) && value.aspect.length === 2;
}

/**
 * Blocks in the same order, a block whose id an earlier block already has given a fresh one, as is a block using
 * an id the site's shared blocks keep for themselves (site.ts).
 */
function uniqueIds(blocks: DocBlock[]): DocBlock[] {
  const seen = new Set<string>();
  return blocks.map((block) => {
    const unique = seen.has(block.id) || isSiteId(block.id) ? { ...block, id: newId('b') } : block;
    seen.add(unique.id);
    return unique;
  });
}

/**
 * A stored page that still has the document's shape (a corrupt or foreign value reads as absent). Repeated block
 * ids, which the solver rejects and the editor cannot tell apart, are repaired.
 */
export function readDoc(value: unknown): EditorDoc | undefined {
  if (!isRecord(value) || typeof value.id !== 'string' || typeof value.title !== 'string') return undefined;
  if (!isRecord(value.heuristic) || !Array.isArray(value.blocks) || !value.blocks.every(isBlock)) return undefined;
  const key = value.heuristic.kind === 'golden' ? 'golden' : String(value.heuristic.ratio);
  const choice = HEURISTIC_CHOICES.find((c) => c.key === key);
  if (!choice) return undefined;
  const doc: EditorDoc = { id: value.id, title: value.title, heuristic: choice.heuristic, blocks: uniqueIds(value.blocks.map(cleanHints).map(themedPicture).map(readTargets)) };
  const variant = value.variant;
  if (typeof variant === 'number' && Number.isInteger(variant) && variant > 0 && variant < VARIANTS) doc.variant = variant;
  if (value.density === 'tight' || value.density === 'roomy') doc.density = value.density;
  if (value.composition === 'lively' || value.composition === 'daring') doc.composition = value.composition;
  const spacing = readSpacing(value.spacing, doc);
  if (spacing) doc.spacing = spacing;
  if (isPackId(value.theme) && value.theme !== DEFAULT_PACK) doc.theme = value.theme;
  const tones = readTones(value.tones, packById(doc.theme));
  if (tones) doc.tones = tones;
  const styles = readStyles(value.styles);
  if (styles) doc.styles = styles;
  return doc;
}

/** The section styles picked ("Try another layout"): a known style and the order it was applied to, per section. */
function readStyles(value: unknown): Record<string, StyleChoice> | undefined {
  if (!isRecord(value)) return undefined;
  const entries = Object.entries(value).flatMap(([key, raw]): [string, StyleChoice][] => {
    if (!isRecord(raw) || !isSectionStyle(raw.style) || !Array.isArray(raw.order) || !raw.order.every((id) => typeof id === 'string')) return [];
    return [[key, { style: raw.style, order: raw.order.map(String) }]];
  });
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

/** Button links (buttonLinks.ts): wrong shapes become Automatic, and a list with nothing chosen is dropped. */
function readTargets(block: DocBlock): DocBlock {
  if (!hasButtonLinks(block) || !('targets' in block)) return block;
  const clean = cleanTargets(block.targets, block.labels.length);
  if (JSON.stringify(clean) === JSON.stringify(block.targets)) return block;
  const out: Record<string, unknown> = { ...block, targets: clean };
  if (!clean) delete out.targets;
  return out as DocBlock;
}

/**
 * Old sample pictures were inline SVGs in fixed `hsl()` colours, outside any theme; they become generated pictures
 * (theme/pictures.ts) seeded from their bytes, so the same old picture always becomes the same new one.
 */
function themedPicture(block: DocBlock): DocBlock {
  if (block.kind !== 'image' || !block.src.startsWith('data:image/svg+xml,') || !block.src.includes('hsl(')) return block;
  const { scene, seed } = pictureFor(block.src);
  return { ...block, src: pictureSrc(scene, seed) };
}

/** Per-role steps: integers on known roles only, and only when the solver's spacing rules allow them. */
function readSpacing(value: unknown, doc: EditorDoc): SpacingOffsets | undefined {
  if (!isRecord(value)) return undefined;
  const spacing: SpacingOffsets = {};
  for (const [key, step] of Object.entries(value)) {
    if (!(SPACING_ROLES as readonly string[]).includes(key) || typeof step !== 'number' || !Number.isInteger(step)) return undefined;
    if (step !== 0) spacing[key as SpacingRole] = step;
  }
  if (Object.keys(spacing).length === 0) return undefined;
  return spacingProblems(doc.heuristic, doc.density, spacing).length === 0 ? spacing : undefined;
}

/** Section colours as role names: old names and raw colours map to the nearest role; anything else is dropped. */
function readTones(value: unknown, pack: Pack): Record<string, SectionTone> | undefined {
  if (!isRecord(value)) return undefined;
  const entries: [string, SectionTone][] = [];
  for (const [key, raw] of Object.entries(value)) {
    const tone = readSectionColour(pack, raw);
    if (tone && tone !== 'background') entries.push([key, tone]);
  }
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

/** The page's fields in the order `readDoc` builds them. */
const DOC_KEYS = ['id', 'title', 'heuristic', 'blocks', 'variant', 'density', 'composition', 'spacing', 'theme', 'tones', 'styles'] as const;

/**
 * The page's stored text: its fields in one fixed order (`DOC_KEYS`, then any others as they come), so the same
 * page is always the same bytes, however its fields were set. What `readDoc` would drop is not written either: a
 * block hint out of range (`cleanHints`), and Classic, which a page shows when it names no Look. So undo, which hands back the page object from before an edit, stores the
 * bytes that were stored then, and storing a page read back from storage stores the bytes it was read from.
 */
export function docText(doc: EditorDoc): string {
  const fields: Record<string, unknown> = { ...doc, blocks: doc.blocks.map(cleanHints), theme: doc.theme === DEFAULT_PACK ? undefined : doc.theme };
  const keys = [...DOC_KEYS, ...Object.keys(fields).filter((k) => !(DOC_KEYS as readonly string[]).includes(k))];
  return JSON.stringify(Object.fromEntries(keys.filter((k) => fields[k] !== undefined).map((k) => [k, fields[k]])));
}

function readIndex(value: unknown): PageIndex {
  if (!isRecord(value) || !Array.isArray(value.pages)) return { current: undefined, pages: [] };
  const pages = value.pages.filter((p): p is PageSummary => isRecord(p) && typeof p.id === 'string' && typeof p.title === 'string' && typeof p.blocks === 'number');
  return { current: typeof value.current === 'string' ? value.current : undefined, pages };
}

export class PageStore {
  constructor(private readonly storage: KeyValueStorage) {}

  index(): PageIndex {
    return readIndex(parse(this.storage.getItem(INDEX_KEY)));
  }

  load(id: string): EditorDoc | undefined {
    return readDoc(parse(this.storage.getItem(pageKey(id))));
  }

  /** Stores the page, then the index; the index is only updated when the page itself was stored. */
  save(doc: EditorDoc): SaveResult {
    const text = docText(doc);
    const stored = this.write(pageKey(doc.id), text);
    if (!stored.ok) return stored;
    const index = this.index();
    const summary: PageSummary = { id: doc.id, title: doc.title, blocks: doc.blocks.length };
    const pages = index.pages.some((p) => p.id === doc.id) ? index.pages.map((p) => (p.id === doc.id ? summary : p)) : [...index.pages, summary];
    const indexed = this.write(INDEX_KEY, JSON.stringify({ current: doc.id, pages }));
    return indexed.ok ? stored : indexed;
  }

  /** Renames a stored page without opening it. */
  retitle(id: string, title: string): SaveResult | undefined {
    const doc = this.load(id);
    if (!doc) return undefined;
    const stored = this.write(pageKey(id), docText({ ...doc, title }));
    if (!stored.ok) return stored;
    const index = this.index();
    this.write(INDEX_KEY, JSON.stringify({ ...index, pages: index.pages.map((p) => (p.id === id ? { ...p, title } : p)) }));
    return stored;
  }

  setCurrent(id: string): void {
    this.write(INDEX_KEY, JSON.stringify({ ...this.index(), current: id }));
  }

  /** Puts the pages in this order; pages the order does not name follow, as they were. */
  setOrder(order: readonly string[]): void {
    const index = this.index();
    const rank = (id: string): number => {
      const i = order.indexOf(id);
      return i < 0 ? order.length : i;
    };
    const pages = index.pages.map((p, i) => ({ p, i })).sort((a, b) => rank(a.p.id) - rank(b.p.id) || a.i - b.i).map(({ p }) => p);
    this.write(INDEX_KEY, JSON.stringify({ ...index, pages }));
  }

  remove(id: string): PageIndex {
    this.storage.removeItem(pageKey(id));
    const index = this.index();
    const pages = index.pages.filter((p) => p.id !== id);
    const next = { current: index.current === id ? pages[0]?.id : index.current, pages };
    this.write(INDEX_KEY, JSON.stringify(next));
    return next;
  }

  private write(key: string, text: string): SaveResult {
    const bytes = text.length * 2;
    try {
      this.storage.setItem(key, text);
      return { ok: true, bytes };
    } catch (error) {
      if (isQuotaError(error)) {
        return { ok: false, reason: 'quota', bytes, message: `Not saved: the browser's storage for this site is full (this page needs ${(bytes / 1048576).toFixed(1)} MB). Delete other pages or shorten this one.` };
      }
      const message = error instanceof Error ? error.message : String(error);
      return { ok: false, reason: 'error', bytes, message: `Not saved: ${message}` };
    }
  }
}
