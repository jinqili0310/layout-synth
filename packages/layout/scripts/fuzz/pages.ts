/**
 * Seeded random pages over the whole input space SPEC 2.4 allows: any block count up to the limit, every
 * kind (composites come from composites.ts), heading levels 1 to 3, text from one word to the character limit
 * (with words up to the width limit),
 * images across the allowed aspect range and crop tolerances (including portrait images that only just crop
 * to square), optional min and max widths, both heuristics and every ratio, and pages from no headings to
 * many, rotated through every heuristic x density (page i: density i mod 3, heuristic floor(i / 3) mod 6, so
 * every 18 pages cover the product and the pages at the block limit see every heuristic). About a third of the
 * pages also carry random legal per-role `spacing` offsets (SPEC 2.1), drawn from a stream of their own so the
 * blocks of a page do not depend on it; about half carry random `fonts` (SPEC 2.7), from another stream; about a
 * third have section styles (styles.ts) applied to their sections, from a third stream. Words are
 * kept within the width limits in every bundled font (SPEC 2.4). Every page is checked with validatePage, so a generator bug cannot pass as a solver result.
 */
import { LIMITS, UNITS_PER_EM } from '../../src/data';
import {
  DENSITIES, SPACING_ROLES, applyStyle, spacingProblems, stylesFor, validatePage, widestWordAdvance, FONTS,
  type Block, type Composition, type Density, type Fonts, type Heuristic, type LayoutPage, type SpacingOffsets,
} from '../../src/index';
import { randomComposite } from './composites';

export type Random = () => number;

/** mulberry32: small, fast and the same on every platform. */
export function seededRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const int = (next: Random, lo: number, hi: number): number => lo + Math.floor(next() * (hi - lo + 1));

function pick<T>(next: Random, items: readonly T[]): T {
  const item = items[Math.floor(next() * items.length)];
  if (item === undefined) throw new Error('pick from an empty list');
  return item;
}

export const HEURISTICS: readonly Heuristic[] = [
  { kind: 'golden' },
  ...(['minor-third', 'major-third', 'perfect-fourth', 'augmented-fourth', 'perfect-fifth'] as const).map((ratio): Heuristic => ({ kind: 'modular', ratio })),
];

const COMMON = ['a', 'of', 'the', 'and', 'grid', 'neat', 'store', 'layout', 'merchant', 'storefront', 'minimum-cost', 'Typography,', 'scale.', '¿qué?', 'ÆØÅ', 'naïve', '«quoted»', '42', '½', 'WWW', 'iii'];
const CHARS = [...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789WMm@&%éüßñçÆ.,;:!?-'];

/** A word within the em limit: mostly common words, sometimes a random one up to the limit. */
function word(next: Random, maxEm: readonly number[]): string {
  if (next() < 0.9) return pick(next, COMMON);
  const [num = 1, den = 1] = maxEm;
  let out = '';
  const target = int(next, 1, 40);
  for (let i = 0; i < target; i++) {
    const candidate = out + pick(next, CHARS);
    if (widestWordAdvance(candidate) * den > num * UNITS_PER_EM) break;
    out = candidate;
  }
  return out || 'a';
}

function words(next: Random, count: number, maxChars: number, maxEm: readonly number[]): string {
  let out = word(next, maxEm);
  for (let i = 1; i < count; i++) {
    const w = word(next, maxEm);
    if (out.length + 1 + w.length > maxChars) break;
    out += ` ${w}`;
  }
  return out;
}

/** Word counts from a one-word caption to a text at the character limit. */
function textLength(next: Random): number {
  const roll = next();
  if (roll < 0.35) return int(next, 1, 12);
  if (roll < 0.8) return int(next, 12, 90);
  if (roll < 0.97) return int(next, 90, 400);
  return int(next, 400, 1200);
}

interface WidthBounds {
  minWidth?: number;
  maxWidth?: number;
}

function bounds(next: Random, share: number): WidthBounds {
  const { minWidthAtMost, maxWidthAtLeast } = LIMITS.boxWidth;
  const out: WidthBounds = {};
  if (next() < share) out.minWidth = next() < 0.2 ? minWidthAtMost : int(next, 0, minWidthAtMost);
  if (next() < share) out.maxWidth = next() < 0.2 ? maxWidthAtLeast : int(next, maxWidthAtLeast, 2400);
  return out;
}

/** An aspect anywhere in [2:3, 4:1], in small or large integer terms, with a crop tolerance that keeps it valid. */
function image(next: Random, id: string, boundShare: number): Block {
  const [minN = 2, minD = 3] = LIMITS.image.minAspect;
  const [maxN = 4, maxD = 1] = LIMITS.image.maxAspect;
  const lo = Math.log(minN / minD);
  const hi = Math.log(maxN / maxD);
  const roll = next();
  const ratio = roll < 0.05 ? minN / minD : roll < 0.1 ? maxN / maxD : Math.exp(lo + next() * (hi - lo));
  const ad = next() < 0.6 ? int(next, 1, 12) : int(next, 13, 2500);
  let an = Math.max(1, Math.round(ratio * ad));
  while (an * minD < minN * ad) an++;
  while (an * maxD > maxN * ad) an--;
  const [tLo = 10, tHi = 50] = LIMITS.image.cropToleranceRange;
  // Square crop (SPEC 2.4): an * (100 + t) >= 100 * ad.
  const tMin = Math.max(tLo, Math.ceil((100 * ad) / an - 100));
  const tolerance = next() < 0.4 && tMin <= LIMITS.image.cropToleranceDefault ? {} : { cropTolerance: next() < 0.3 ? tMin : int(next, tMin, tHi) };
  return { id, kind: 'image', src: `https://img.example/${id}.jpg`, aspect: [an, ad], ...tolerance, ...caption(next), ...bounds(next, boundShare), ...edges(next) };
}

/** An image's optional caption (SPEC 2.2): absent on most images, else one word up to the character limit. */
function caption(next: Random): { caption?: string } {
  const roll = next();
  if (roll < 0.6) return {};
  const { captionChars, captionWordEm } = LIMITS.image;
  const count = roll < 0.95 ? int(next, 1, 12) : captionChars;
  return { caption: words(next, count, captionChars, captionWordEm) };
}

/** An image's `bleed` and `slant` (SPEC 2.8): each absent (the composition decides), true or false. */
function edges(next: Random): { bleed?: boolean; slant?: boolean } {
  const flag = (): boolean | undefined => [undefined, undefined, true, false][int(next, 0, 3)];
  const bleed = flag();
  const slant = flag();
  return { ...(bleed === undefined ? {} : { bleed }), ...(slant === undefined ? {} : { slant }) };
}

/**
 * Block mix of a page: the probability that a block is a heading (0: one long section), an image or a
 * composite (SPEC 2.5), that a text or image has bounds, and that a non-heading block has layout hints (SPEC 2.6).
 */
export interface BlockMix {
  headings: number;
  images: number;
  /** 0 when absent. */
  composites?: number;
  bounds: number;
  /** 0 when absent. */
  hints?: number;
}

export interface PageShape extends BlockMix {
  blocks: number;
  heuristic: Heuristic;
  density: Density;
  variant: number | undefined;
}

/** Random `beside` and `span` hints (SPEC 2.6), each present about half the time, and a `variant` (SPEC 2.8) a quarter of it. */
function hints(next: Random): { beside?: boolean; span?: number; variant?: number } {
  const beside = next() < 0.5 ? { beside: next() < 0.8 } : {};
  const span = next() < 0.5 ? { span: int(next, 1, LIMITS.hints.spanColumns) } : {};
  return next() < 0.25 ? { ...beside, ...span, variant: int(next, 0, LIMITS.hints.variants - 1) } : { ...beside, ...span };
}

export function randomBlock(next: Random, id: string, mix: BlockMix): Block {
  const block = plainBlock(next, id, mix);
  if (block.kind === 'heading' || !mix.hints || next() >= mix.hints) return block;
  return { ...block, ...hints(next) };
}

function plainBlock(next: Random, id: string, mix: BlockMix): Block {
  const roll = next();
  if (roll < mix.headings) {
    return { id, kind: 'heading', level: int(next, 1, 3), text: words(next, int(next, 1, 14), LIMITS.heading.maxChars, LIMITS.heading.maxWordEm) };
  }
  if (roll < mix.headings + mix.images) return image(next, id, mix.bounds);
  if (roll < mix.headings + mix.images + (mix.composites ?? 0)) return randomComposite(next, id);
  return { id, kind: 'text', text: words(next, textLength(next), LIMITS.text.maxChars, LIMITS.text.maxWordEm), ...bounds(next, mix.bounds) };
}

export function randomMix(next: Random): BlockMix {
  return {
    headings: pick(next, [0, 0.01, 0.05, 0.1, 0.3]),
    images: pick(next, [0.05, 0.25, 0.4, 0.6]),
    bounds: pick(next, [0, 0.1, 0.3]),
    composites: pick(next, [0, 0.1, 0.25, 0.5]),
    hints: pick(next, [0, 0.1, 0.3]),
  };
}

/** The shape of the i-th page of a run: every fourth page is at or near the block limit, every eighth at it. */
export function pageShape(next: Random, index: number, maxBlocks: number): PageShape {
  const blocks = index % 4 === 0 ? (index % 8 === 0 ? maxBlocks : int(next, Math.max(0, maxBlocks - 50), maxBlocks)) : int(next, 0, maxBlocks);
  const roll = pick(next, [-1, -1, ...Array.from({ length: LIMITS.hints.variants }, (_, v) => v)]);
  const variant = roll < 0 ? undefined : roll;
  pick(next, HEURISTICS);
  const heuristic = HEURISTICS[Math.floor(index / DENSITIES.length) % HEURISTICS.length] ?? { kind: 'golden' };
  const density = DENSITIES[index % DENSITIES.length] ?? 'normal';
  return { blocks, heuristic, density, variant, ...randomMix(next) };
}

/** Tries for a legal spacing before randomSpacing gives up and returns no offsets. */
const SPACING_TRIES = 20;
/** Share of fuzz pages that carry a `spacing`. */
const SPACING_SHARE = 1 / 3;

/** Random per-role offsets in -2..2 that break no spacing rule at the density (SPEC 3.5); zero offsets are left out. */
export function randomSpacing(next: Random, heuristic: Heuristic, density: Density): SpacingOffsets {
  for (let attempt = 0; attempt < SPACING_TRIES; attempt++) {
    const spacing: SpacingOffsets = {};
    for (const role of SPACING_ROLES) {
      const step = int(next, -2, 2);
      if (step !== 0) spacing[role] = step;
    }
    if (spacingProblems(heuristic, density, spacing).length === 0) return spacing;
  }
  return {};
}

/** The page's spacing, from a stream of its own: absent on about two pages in three, or when no offset is drawn. */
function pageSpacing(seed: number, index: number, shape: PageShape): { spacing?: SpacingOffsets } {
  const next = seededRandom(Math.imul(seed ^ 0x5bd1e995, 1_000_033) + index);
  if (next() >= SPACING_SHARE) return {};
  const spacing = randomSpacing(next, shape.heuristic, shape.density);
  return Object.keys(spacing).length === 0 ? {} : { spacing };
}

/** The page's fonts (SPEC 2.7), from a stream of their own: absent on about half the pages, else each field a random bundled font or absent. */
function pageFonts(seed: number, index: number): { fonts?: Fonts } {
  const next = seededRandom(Math.imul(seed ^ 0x27d4eb2f, 1_000_037) + index);
  if (next() < 0.5) return {};
  const ids = FONTS.map((font) => font.id);
  const fonts: Fonts = {};
  if (next() < 0.8) fonts.display = pick(next, ids);
  if (next() < 0.8) fonts.body = pick(next, ids);
  return Object.keys(fonts).length === 0 ? {} : { fonts };
}

/** The page's composition (SPEC 2.8), from a stream of its own: absent (calm) on about half the pages. */
function pageComposition(seed: number, index: number): { composition?: Composition } {
  const next = seededRandom(Math.imul(seed ^ 0x165667b1, 1_000_039) + index);
  const composition = ([undefined, undefined, 'calm', 'lively', 'daring'] as const)[int(next, 0, 4)];
  return composition === undefined ? {} : { composition };
}

/** Share of fuzz pages whose sections are given section styles (styles.ts). */
const STYLE_SHARE = 1 / 3;

/**
 * The page's blocks with section styles, from a stream of their own: on about a third of the pages each section
 * (split at headings) takes, half the time, one of the styles that suit it.
 */
export function styledBlocks(seed: number, index: number, blocks: readonly Block[]): Block[] {
  const next = seededRandom(Math.imul(seed ^ 0x3c6ef372, 1_000_081) + index);
  if (next() >= STYLE_SHARE) return [...blocks];
  const sections: Block[][] = [];
  for (const block of blocks) {
    const last = sections[sections.length - 1];
    if (block.kind === 'heading' || !last) sections.push([block]);
    else last.push(block);
  }
  return sections.flatMap((section) => {
    const styles = stylesFor(section);
    if (styles.length === 0 || next() < 0.5) return section;
    return applyStyle(pick(next, styles), section) ?? section;
  });
}

export function fuzzPage(seed: number, index: number, maxBlocks: number = LIMITS.maxBlocks): LayoutPage {
  const next = seededRandom(Math.imul(seed, 1_000_003) + index);
  const shape = pageShape(next, index, maxBlocks);
  const blocks = styledBlocks(seed, index, Array.from({ length: shape.blocks }, (_, i) => randomBlock(next, `p${index}b${i}`, shape)));
  const page: LayoutPage = {
    format: 'layout-page/1', heuristic: shape.heuristic, ...(shape.density === 'normal' ? {} : { density: shape.density }),
    ...pageSpacing(seed, index, shape), ...pageFonts(seed, index), ...pageComposition(seed, index), ...(shape.variant === undefined ? {} : { variant: shape.variant }), blocks,
  };
  const issues = validatePage(page);
  if (issues.length > 0) throw new Error(`fuzz page ${seed}/${index} is invalid: ${JSON.stringify(issues.slice(0, 3))}`);
  return page;
}
