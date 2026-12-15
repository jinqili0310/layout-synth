/** Blocks prepared once per page: measured text, image terms and width bounds, with per-width line caches. */
import { compositeNeed, compositeParts, firstBaseline, isComposite, type CompositeKind, type Part, type PartGrid } from './composite';
import { LIMITS, MAX_WIDTH, UNITS_PER_EM, type LaneName } from './data';
import { defaultLane, defaultSpan } from './defaults';
import { pageFonts, type PageFonts } from './fonts';
import { countLines, measureText, type LineCount, type MeasuredText } from './text';
import type { Block } from './types.generated';

interface Bounds {
  id: string;
  minWidth: number;
  maxWidth: number;
  /** Hint (SPEC 2.6): the block would rather start no row of its own. */
  beside: boolean;
  /** Hint (SPEC 2.6): preferred span in twelfths of the content width; the kind's default span (3.7) when unset. */
  span: number | undefined;
  /** The block has a span hint of its own (it was resized), so the `default.lane` rule does not bind it (3.7). */
  resized: boolean;
  /** The kind's default lane (SPEC 3.7). */
  lane: LaneName;
  /** First baseline offset in half lines (SPEC 2.5), -1 when the box has none. */
  beta: number;
  /** Headings, menu bars and footers have a full-lane row of their own (SPEC 3.3): hard breaks of the search. */
  alone: boolean;
  /** The block's own variant (SPEC 2.6): the profile of the rows it starts; undefined uses the page's. */
  variant: number | undefined;
}

export interface PreparedText extends Bounds {
  kind: 'text' | 'heading';
  /** Heading level, 0 for a paragraph. */
  level: number;
  text: MeasuredText;
  /** Line counts per font size, indexed by box width; 0 = not yet counted. */
  lines: Map<number, Int32Array>;
}

export interface PreparedImage extends Bounds {
  kind: 'image';
  an: number;
  ad: number;
  tolerance: number;
  /** The block's own bleed and slant (SPEC 2.8); undefined takes the composition's default. */
  bleed: boolean | undefined;
  slant: boolean | undefined;
  /** The caption (SPEC 2.2, 3.4) measured in the body font, and its line counts per font size by box width. */
  caption: MeasuredText | undefined;
  captionLines: Map<number, Int32Array>;
}

export interface PreparedComposite extends Bounds {
  kind: 'composite';
  block: CompositeKind;
  parts: readonly Part[];
  /** The `lines` part with the most characters (the first on ties): its measure is what the cost judges. */
  longest: Extract<Part, { kind: 'lines' }> | undefined;
  /** Need per (font size, line height, grid) key, indexed by box width: 0 = not yet computed, -1 = overflow. */
  need: Map<number, Int32Array>;
  /** Line count of `longest` per font size, indexed by box width; 0 = not yet counted. */
  longestLines: Map<number, Int32Array>;
}

export type Prepared = PreparedText | PreparedImage | PreparedComposite;

/** Kinds that always stand alone in the full lane (SPEC 3.3); their hints have no effect (2.6). */
const ALONE: ReadonlySet<Block['kind']> = new Set(['menu', 'footer']);
/** Kinds that stand alone in the full lane until resized, i.e. while they have no `span` of their own (3.3). */
const ALONE_UNRESIZED: ReadonlySet<Block['kind']> = new Set(['divider', 'banner']);

function standsAlone(block: Exclude<Block, { kind: 'heading' }>): boolean {
  if (ALONE.has(block.kind)) return true;
  return ALONE_UNRESIZED.has(block.kind) && block.span === undefined;
}

function hintsOf(block: Block, beta: number): Pick<Bounds, 'beside' | 'span' | 'resized' | 'lane' | 'beta' | 'alone' | 'variant'> {
  const lane = defaultLane(block.kind);
  const { variant } = block;
  if (block.kind === 'heading' || standsAlone(block)) return { beside: false, span: undefined, resized: false, lane, beta, alone: true, variant };
  return { beside: block.beside ?? false, span: block.span ?? defaultSpan(block.kind), resized: block.span !== undefined, lane, beta, alone: false, variant };
}

function prepareComposite(block: Block & { kind: CompositeKind }, fonts: PageFonts): PreparedComposite {
  const parts = compositeParts(block, fonts.body, fonts.display);
  let longest: PreparedComposite['longest'];
  for (const part of parts) {
    if (part.kind === 'lines' && (!longest || part.text.chars > longest.text.chars)) longest = part;
  }
  return { kind: 'composite', block: block.kind, id: block.id, ...hintsOf(block, firstBaseline(parts)), minWidth: 0, maxWidth: Number.POSITIVE_INFINITY, parts, longest, need: new Map(), longestLines: new Map() };
}

function prepareBlock(block: Block, fonts: PageFonts): Prepared {
  if (isComposite(block)) return prepareComposite(block, fonts);
  if (block.kind === 'image') {
    return {
      kind: 'image', id: block.id, ...hintsOf(block, -1), minWidth: block.minWidth ?? 0, maxWidth: block.maxWidth ?? Number.POSITIVE_INFINITY,
      an: block.aspect[0], ad: block.aspect[1], tolerance: block.cropTolerance ?? LIMITS.image.cropToleranceDefault,
      bleed: block.bleed, slant: block.slant,
      caption: block.caption === undefined ? undefined : measureText(block.caption, fonts.body), captionLines: new Map(),
    };
  }
  const bounds = block.kind === 'text' ? { minWidth: block.minWidth ?? 0, maxWidth: block.maxWidth ?? Number.POSITIVE_INFINITY } : { minWidth: 0, maxWidth: Number.POSITIVE_INFINITY };
  const level = block.kind === 'heading' ? block.level : 0;
  return { kind: block.kind, id: block.id, level, ...hintsOf(block, 0), ...bounds, text: measureText(block.text, level > 0 ? fonts.display : fonts.body), lines: new Map() };
}

/** Blocks measured in the page's fonts (SPEC 2.7): headings in the display font, the rest in the body font. */
export function prepareBlocks(blocks: readonly Block[], fonts: PageFonts = pageFonts(undefined)): Prepared[] {
  return blocks.map((block) => prepareBlock(block, fonts));
}

function cachedLines(text: MeasuredText, cache: Map<number, Int32Array>, size: number, width: number): LineCount {
  const overflow = text.widest * size > (width - 1) * UNITS_PER_EM;
  if (width < 1 || width > MAX_WIDTH) return { lines: countLines(text, size, width).lines, overflow };
  let table = cache.get(size);
  if (!table) {
    table = new Int32Array(MAX_WIDTH + 1);
    cache.set(size, table);
  }
  let lines = table[width] ?? 0;
  if (lines === 0) {
    lines = countLines(text, size, width).lines;
    table[width] = lines;
  }
  return { lines, overflow };
}

/** Line count of a prepared text at a font size and box width, cached per (size, width). */
export function linesAt(item: PreparedText, size: number, width: number): LineCount {
  return cachedLines(item.text, item.lines, size, width);
}

/** Line count of an image's caption at a font size and box width (SPEC 3.4); no lines without a caption. */
export function captionLinesAt(item: PreparedImage, size: number, width: number): LineCount {
  return item.caption ? cachedLines(item.caption, item.captionLines, size, width) : { lines: 0, overflow: false };
}

/** A composite box's need at a font size, line height, width and grid (SPEC 2.5), cached; -1 when a part overflows. */
export function needAt(item: PreparedComposite, size: number, lineHeight: number, width: number, grid?: PartGrid): number {
  if (width < 1 || width > MAX_WIDTH) return compositeNeed(item.parts, size, lineHeight, width, grid);
  const key = ((size * 4096 + lineHeight) * 1024 + (grid?.gutter ?? 0)) * 16 + (grid?.columns ?? 0);
  let table = item.need.get(key);
  if (!table) {
    table = new Int32Array(MAX_WIDTH + 1);
    item.need.set(key, table);
  }
  let need = table[width] ?? 0;
  if (need === 0) {
    need = compositeNeed(item.parts, size, lineHeight, width, grid);
    table[width] = need;
  }
  return need;
}

/** Lines of a composite's longest text part at a font size and box width, cached. */
export function longestLinesAt(item: PreparedComposite, size: number, width: number): number {
  const longest = item.longest;
  if (!longest) return 0;
  const measure = width - longest.inset * size;
  if (width < 1 || width > MAX_WIDTH) return countLines(longest.text, size, measure).lines;
  let table = item.longestLines.get(size);
  if (!table) {
    table = new Int32Array(MAX_WIDTH + 1);
    item.longestLines.set(size, table);
  }
  let lines = table[width] ?? 0;
  if (lines === 0) {
    lines = countLines(longest.text, size, measure).lines;
    table[width] = lines;
  }
  return lines;
}
