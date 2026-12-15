/**
 * Theme packs (docs/editor/themes.md): named sets of role colours from docs/editor/themes.json. Sections pick a
 * section colour, and a shared scheme maps each paint slot to a role, so everything drawn is a role of the pack.
 */
import type { FontId } from '@layout-synth/layout';
import themesJson from '../../../../docs/editor/themes.json';
import type { PicturePalette } from './pictures';

export type SectionColour = 'background' | 'soft' | 'accent' | 'inverse';
export type Slot = 'bg' | 'surface' | 'soft' | 'line' | 'field' | 'ink' | 'muted' | 'title' | 'accent' | 'onAccent' | 'tint' | 'sky' | 'far' | 'near' | 'sun';

export interface Pack {
  id: string;
  name: string;
  description: string;
  dark: boolean;
  /** The pack's font pairing (SPEC 2.7): headings in `display`, everything else in `body`. */
  fonts: { display: FontId; body: FontId };
  roles: Readonly<Record<string, string>>;
}

export interface ContrastRule {
  fg: Slot;
  bg: Slot;
  min: number;
  use: string;
}

export const SECTION_COLOURS: readonly SectionColour[] = ['background', 'soft', 'accent', 'inverse'];
export const SLOTS = themesJson.slots as readonly Slot[];
export const ROLES: readonly string[] = themesJson.roles;
export const PACKS = themesJson.packs as readonly Pack[];
export const RULES = themesJson.rules as readonly ContrastRule[];
export const DEFAULT_PACK = 'classic';

const SCHEMES = themesJson.schemes as Readonly<Record<SectionColour, Readonly<Record<Slot, string>>>>;

export function isPackId(value: unknown): value is string {
  return typeof value === 'string' && PACKS.some((p) => p.id === value);
}

export function isSectionColour(value: unknown): value is SectionColour {
  return typeof value === 'string' && (SECTION_COLOURS as readonly string[]).includes(value);
}

export function packById(id: string | undefined): Pack {
  return PACKS.find((p) => p.id === id) ?? PACKS.find((p) => p.id === DEFAULT_PACK) ?? fail(`No "${DEFAULT_PACK}" pack.`);
}

function fail(message: string): never {
  throw new Error(message);
}

/** The role a slot takes in a section colour. */
export function slotRole(tone: SectionColour, slot: Slot): string {
  return SCHEMES[tone][slot];
}

/** Every slot's hex colour for a section colour in a pack. */
export function schemeColours(pack: Pack, tone: SectionColour): Record<Slot, string> {
  const out = {} as Record<Slot, string>;
  for (const slot of SLOTS) out[slot] = pack.roles[slotRole(tone, slot)] ?? fail(`Pack "${pack.id}" has no role "${slotRole(tone, slot)}".`);
  return out;
}

export function picturePalette(pack: Pack, tone: SectionColour): PicturePalette {
  const c = schemeColours(pack, tone);
  return { sky: c.sky, far: c.far, near: c.near, sun: c.sun };
}

function channel(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** [r, g, b] 0–255 of a `#rgb` or `#rrggbb` colour, or undefined. */
export function hexRgb(hex: string): [number, number, number] | undefined {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m?.[1]) return undefined;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

function luminance(hex: string): number {
  const [r, g, b] = hexRgb(hex) ?? fail(`Not a hex colour: ${hex}.`);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG 2 contrast ratio. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** [r, g, b] of `#rgb`, `#rrggbb` or `rgb()/rgba()` (opaque only), or undefined for anything else. */
export function rawRgb(value: string): [number, number, number] | undefined {
  const hex = hexRgb(value);
  if (hex) return hex;
  const m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*(1|1\.0+)\s*)?\)$/i.exec(value.trim());
  if (!m) return undefined;
  const rgb = [m[1], m[2], m[3]].map(Number) as [number, number, number];
  return rgb.every((v) => v <= 255) ? rgb : undefined;
}

/** A raw colour mapped to the section colour of the pack whose background is nearest in RGB, else undefined. */
export function nearestSectionColour(pack: Pack, raw: string): SectionColour | undefined {
  const rgb = rawRgb(raw);
  if (!rgb) return undefined;
  let best: SectionColour | undefined;
  let bestD = Infinity;
  for (const tone of SECTION_COLOURS) {
    const bg = hexRgb(schemeColours(pack, tone).bg) ?? [0, 0, 0];
    const d = bg.reduce((s, v, i) => s + (v - (rgb[i] ?? 0)) ** 2, 0);
    if (d < bestD) [best, bestD] = [tone, d];
  }
  return best;
}

/** Old tone names (before themes) and raw colours, as a section colour of the pack. */
export function readSectionColour(pack: Pack, value: unknown): SectionColour | undefined {
  if (typeof value !== 'string') return undefined;
  const legacy: Readonly<Record<string, SectionColour>> = { white: 'background', grey: 'soft', dark: 'inverse' };
  if (isSectionColour(value)) return value;
  return legacy[value] ?? nearestSectionColour(pack, value);
}
