/**
 * Sections and their colours. A section starts at each heading (blocks before the first heading form the
 * "start" section). A colour is a theme token only: a full-width band behind the section's rows and the tone's
 * text colours on its boxes. Nothing about positions or sizes changes.
 */
import type { DocBlock, EditorDoc, SectionTone } from './doc';
import { isSiteId } from './site';

export const START_SECTION = 'start';
export const SECTION_TONES: readonly SectionTone[] = ['background', 'soft', 'accent', 'inverse'];

export interface Band {
  key: string;
  tone: SectionTone;
  /** Page pixels, from the top of the content (the first row's top is 0). */
  top: number;
  height: number;
}

interface SectionBlock {
  id: string;
  kind: string;
}

/**
 * The section key of every block: the id of the heading that opens its section, or "start". The site's top and
 * footer (site.ts) are sections of their own, keyed by their ids.
 */
export function sectionKeys(blocks: readonly SectionBlock[]): Map<string, string> {
  const keys = new Map<string, string>();
  let key = START_SECTION;
  for (const block of blocks) {
    if (isSiteId(block.id)) {
      keys.set(block.id, block.id);
      continue;
    }
    if (block.kind === 'heading') key = block.id;
    keys.set(block.id, key);
  }
  return keys;
}

export function sectionOf(blocks: readonly DocBlock[], id: string | undefined): string {
  const keys = sectionKeys(blocks);
  return (id !== undefined ? keys.get(id) : undefined) ?? keys.get(blocks[0]?.id ?? '') ?? START_SECTION;
}

export function setSectionTone(doc: EditorDoc, key: string, tone: SectionTone): EditorDoc {
  const tones = { ...doc.tones };
  if (tone === 'background') delete tones[key];
  else tones[key] = tone;
  const next: EditorDoc = { ...doc, tones };
  if (Object.keys(tones).length === 0) delete next.tones;
  return next;
}

/** The tone of every block in a coloured section. */
export function blockTones(keys: ReadonlyMap<string, string>, tones: Readonly<Record<string, SectionTone>> | undefined): Map<string, SectionTone> {
  const out = new Map<string, SectionTone>();
  if (!tones) return out;
  for (const [id, key] of keys) {
    const tone = tones[key];
    if (tone && tone !== 'background') out.set(id, tone);
  }
  return out;
}

interface BandBox {
  id: string;
  y: number;
  height: number;
}

interface Extent {
  key: string;
  top: number;
  bottom: number;
}

function extents(boxes: readonly BandBox[], keys: ReadonlyMap<string, string>): Extent[] {
  const byKey = new Map<string, Extent>();
  for (const box of boxes) {
    const key = keys.get(box.id);
    if (key === undefined) continue;
    const e = byKey.get(key);
    if (e) {
      e.top = Math.min(e.top, box.y);
      e.bottom = Math.max(e.bottom, box.y + box.height);
    } else byKey.set(key, { key, top: box.y, bottom: box.y + box.height });
  }
  return [...byKey.values()].sort((a, b) => a.top - b.top);
}

/**
 * The coloured bands of a placement: each section from halfway between it and the section above to halfway
 * between it and the section below; the first reaches up by `pad` and the last down by `pad` (the page padding).
 */
export function sectionBands(boxes: readonly BandBox[], keys: ReadonlyMap<string, string>, tones: Readonly<Record<string, SectionTone>> | undefined, pad: number): Band[] {
  if (!tones || Object.keys(tones).length === 0) return [];
  const list = extents(boxes, keys);
  const bands: Band[] = [];
  list.forEach((e, i) => {
    const tone = tones[e.key];
    if (!tone || tone === 'background') return;
    const prev = list[i - 1];
    const next = list[i + 1];
    const top = prev ? Math.round((prev.bottom + e.top) / 2) : -pad;
    const bottom = next ? Math.round((e.bottom + next.top) / 2) : e.bottom + pad;
    bands.push({ key: e.key, tone, top, height: bottom - top });
  });
  return bands;
}
