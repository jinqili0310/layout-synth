/**
 * Sections and their colours. A section starts at each heading (blocks before the first heading form the
 * "start" section). A colour is a theme token only: a full-width band behind the section's rows and the tone's
 * text colours on its boxes. Nothing about positions or sizes changes.
 */
import type { DocBlock, EditorDoc, SectionTone } from './doc';
import type { Insertion } from './insertion';
import { contentLabel } from './labels';
import { isSiteId, SITE_FOOTER, SITE_TOP } from './site';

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
  kind?: string;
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

/** A section's stretch of the page, in page pixels from the top of the content. */
export interface SectionSpan {
  key: string;
  top: number;
  height: number;
}

/** Whether the page ends on a footer: it then has no padding below it (SPEC 2.5 "Surfaces"). */
export function endsWithFooter(boxes: readonly BandBox[]): boolean {
  const last = boxes.reduce<BandBox | undefined>((low, b) => (!low || b.y + b.height >= low.y + low.height ? b : low), undefined);
  return last?.kind === 'footer';
}

/** The page padding below the last box: none under a footer, whose own padding is its surface's. */
export function bottomPadding(boxes: readonly BandBox[], pad: number): number {
  return endsWithFooter(boxes) ? 0 : pad;
}

/**
 * Every laid-out section's stretch of the page: from halfway between it and the section above to halfway between
 * it and the section below; the first reaches up by `pad` and the last down by `bottomPadding`. A section that
 * starts with a footer starts at the footer's top, so the footer's padding is the same above and below its text.
 */
export function sectionSpans(boxes: readonly BandBox[], keys: ReadonlyMap<string, string>, pad: number): SectionSpan[] {
  const list = extents(boxes, keys);
  const footerTops = new Set(boxes.filter((b) => b.kind === 'footer').map((b) => b.y));
  const below = bottomPadding(boxes, pad);
  const edge = (above: Extent, under: Extent): number => (footerTops.has(under.top) ? under.top : Math.round((above.bottom + under.top) / 2));
  return list.map((e, i) => {
    const prev = list[i - 1];
    const next = list[i + 1];
    const top = prev ? edge(prev, e) : -pad;
    const bottom = next ? edge(e, next) : e.bottom + below;
    return { key: e.key, top, height: bottom - top };
  });
}

/** The coloured bands of a placement: the spans (`sectionSpans`) of the sections with a colour. */
export function sectionBands(boxes: readonly BandBox[], keys: ReadonlyMap<string, string>, tones: Readonly<Record<string, SectionTone>> | undefined, pad: number): Band[] {
  if (!tones || Object.keys(tones).length === 0) return [];
  return sectionSpans(boxes, keys, pad).flatMap((span) => {
    const tone = tones[span.key];
    return tone && tone !== 'background' ? [{ ...span, tone }] : [];
  });
}

/** A section and its blocks, in page order. `shared` sections are the site's top and footer (site.ts). */
export interface SectionGroup {
  key: string;
  shared: boolean;
  ids: string[];
}

export function sectionGroups(blocks: readonly SectionBlock[]): SectionGroup[] {
  const keys = sectionKeys(blocks);
  const groups: SectionGroup[] = [];
  for (const block of blocks) {
    const key = keys.get(block.id) ?? START_SECTION;
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.ids.push(block.id);
    else groups.push({ key, shared: isSiteId(key), ids: [block.id] });
  }
  return groups;
}

/** What the outline and the canvas call a section: its heading's text. */
export function sectionName(key: string, blocks: readonly DocBlock[]): string {
  if (key === SITE_TOP) return 'Top of every page';
  if (key === SITE_FOOTER) return 'Footer';
  if (key === START_SECTION) {
    const first = blocks.find((b) => !isSiteId(b.id));
    return (first?.kind === 'hero' && contentLabel(first)) || 'Intro';
  }
  const heading = blocks.find((b) => b.id === key);
  return (heading && contentLabel(heading)) || 'Untitled section';
}

/** Where "Add block" at the end of a section puts the new block: after the section's last block. */
export function sectionEnd(group: SectionGroup): Insertion | undefined {
  const last = group.ids[group.ids.length - 1];
  return last === undefined ? undefined : { id: last, where: 'after' };
}

/** A place "+ New section" can open a section: above a section (`before`, its key), or after the last one. */
export interface NewSectionSpot {
  at: Insertion;
  before: string | undefined;
}

/** Above every section of the page itself, and after the last one (above the site's footer, when there is one). */
export function newSectionSpots(groups: readonly SectionGroup[]): NewSectionSpot[] {
  const own = groups.filter((g) => !g.shared);
  const spots = own.flatMap((g): NewSectionSpot[] => (g.ids[0] === undefined ? [] : [{ at: { id: g.ids[0], where: 'before' }, before: g.key }]));
  const last = own[own.length - 1];
  const end = groups.some((g) => g.key === SITE_FOOTER) ? { id: SITE_FOOTER, where: 'before' as const } : last && sectionEnd(last);
  if (end) spots.push({ at: end, before: undefined });
  return spots;
}
