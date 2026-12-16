/**
 * Section layout styles: named, deterministic rule sets that rewrite a section's layout hints (SPEC 2.6) and the
 * order of its blocks, such as "Picture left" or "Grid, 3 across". A style only produces `beside` and `span` hints
 * and a reading order, so the solver still lays the section out by its rules (rows fill their lane, sizes snap to
 * the scale) and every result is a valid layout; on phones hints do not count and blocks stack by rule. Blocks
 * that stand alone (headings, menu bars, footers, dividers, banners) are never hinted or moved: they split a
 * section into runs, and each run is styled on its own. A style clears every block's `variant`, so the page's
 * cost profile decides.
 */

/** The fields of a block a style reads and writes; the rest is kept as it is. */
export interface StyleBlock {
  id: string;
  kind: string;
  beside?: boolean;
  span?: number;
  variant?: number;
}

export const SECTION_STYLES = [
  'stacked', 'picture-left', 'picture-right', 'zigzag', 'split-third', 'split-two-thirds', 'feature', 'grid-2', 'grid-3', 'grid-4', 'banner', 'mosaic',
] as const;

export type SectionStyle = (typeof SECTION_STYLES)[number];

export const STYLE_LABELS: Readonly<Record<SectionStyle, string>> = {
  stacked: 'Stacked',
  'picture-left': 'Picture left',
  'picture-right': 'Picture right',
  zigzag: 'Zigzag',
  'split-third': 'Split ⅓–⅔',
  'split-two-thirds': 'Split ⅔–⅓',
  feature: 'Feature',
  'grid-2': 'Grid, 2 across',
  'grid-3': 'Grid, 3 across',
  'grid-4': 'Grid, 4 across',
  banner: 'Banner',
  mosaic: 'Mosaic',
};

const COLUMNS = 12;
const FIXED_KINDS: ReadonlySet<string> = new Set(['heading', 'menu', 'footer', 'divider', 'banner']);
/** Span pairs a mosaic cycles through, in twelfths. */
const MOSAIC: readonly (readonly [number, number])[] = [[8, 4], [4, 8], [6, 6]];

export function isSectionStyle(value: unknown): value is SectionStyle {
  return typeof value === 'string' && (SECTION_STYLES as readonly string[]).includes(value);
}

/** Whether a style leaves this block alone: it stands in a row of its own (SPEC 3.3). */
export function isFixedBlock(block: StyleBlock): boolean {
  return FIXED_KINDS.has(block.kind);
}

/** The block without its hints and variant, then with the given ones. */
function hinted<T extends StyleBlock>(block: T, beside: boolean, span?: number): T {
  const { beside: _beside, span: _span, variant: _variant, ...rest } = block;
  return { ...rest, ...(beside ? { beside: true } : {}), ...(span === undefined ? {} : { span }) } as T;
}

function withoutVariant<T extends StyleBlock>(block: T): T {
  if (block.variant === undefined) return block;
  const { variant: _variant, ...rest } = block;
  return rest as T;
}

/** A picture and the text next to it, or a block on its own. */
interface Unit<T> {
  image?: T;
  text?: T;
  items: T[];
}

const isImage = (block: StyleBlock): boolean => block.kind === 'image';

/** Units in reading order: a picture and an adjacent non-picture pair up, left to right; any other block is single. */
function unitsOf<T extends StyleBlock>(run: readonly T[]): Unit<T>[] {
  const units: Unit<T>[] = [];
  for (let i = 0; i < run.length; i++) {
    const a = run[i];
    const b = run[i + 1];
    if (a === undefined) continue;
    if (b !== undefined && isImage(a) !== isImage(b)) {
      units.push(isImage(a) ? { image: a, text: b, items: [a, b] } : { image: b, text: a, items: [a, b] });
      i++;
    } else units.push({ items: [a] });
  }
  return units;
}

const pairs = <T>(units: readonly Unit<T>[]): number => units.filter((u) => u.image !== undefined).length;

/** A row of blocks: the first starts it, the others ask to sit beside it, each with its span. */
function row<T extends StyleBlock>(items: readonly T[], spans: readonly (number | undefined)[]): T[] {
  return items.map((block, i) => hinted(block, i > 0, spans[i % spans.length]));
}

function pictureSide<T extends StyleBlock>(units: readonly Unit<T>[], left: (pair: number) => boolean): T[] {
  let pair = 0;
  return units.flatMap((u) => {
    if (!u.image || !u.text) return u.items.map((b) => hinted(b, false));
    const items = left(pair++) ? [u.image, u.text] : [u.text, u.image];
    return row(items, [6]);
  });
}

function stacked<T extends StyleBlock>(units: readonly Unit<T>[]): T[] {
  return units.flatMap((u) => (u.image && u.text ? [u.image, u.text] : u.items)).map((b) => hinted(b, false, 8));
}

/** Two blocks at a time side by side, spans from the cycle; pictures pair with their text when the run has pairs. */
function duos<T extends StyleBlock>(run: readonly T[], units: readonly Unit<T>[], cycle: readonly (readonly [number, number])[]): T[] {
  const groups = pairs(units) > 0 ? units.map((u) => u.items) : chunks(run, 2);
  return groups.flatMap((group, i) => (group.length === 2 ? row(group, cycle[i % cycle.length] ?? [6, 6]) : group.map((b) => hinted(b, false))));
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** n across: pairs give a row of n pictures over a row of their n texts; other blocks fill rows of n. */
function grid<T extends StyleBlock>(run: readonly T[], units: readonly Unit<T>[], n: number): T[] {
  const span = COLUMNS / n;
  const allPairs = units.every((u) => u.image && u.text);
  if (!allPairs) return chunks(run, n).flatMap((group) => row(group, [span]));
  return chunks(units, n).flatMap((group) => [
    ...row(group.flatMap((u) => (u.image ? [u.image] : [])), [span]),
    ...row(group.flatMap((u) => (u.text ? [u.text] : [])), [span]),
  ]);
}

function feature<T extends StyleBlock>(run: readonly T[]): T[] {
  const [first, second, ...rest] = run;
  if (!first || !second) return [];
  return [...row([first, second], [8, 4]), ...chunks(rest, 3).flatMap((group) => row(group, [4]))];
}

function banner<T extends StyleBlock>(run: readonly T[]): T[] {
  const picture = run.find(isImage);
  if (!picture) return [];
  return [hinted(picture, false, COLUMNS), ...run.filter((b) => b !== picture).map((b) => hinted(b, false))];
}

/** The run as the style lays it out, or undefined when the style does not suit its blocks. */
function styleRun<T extends StyleBlock>(style: SectionStyle, run: readonly T[]): T[] | undefined {
  const units = unitsOf(run);
  const images = run.filter(isImage).length;
  switch (style) {
    case 'stacked': return run.length > 0 ? stacked(units) : undefined;
    case 'picture-left': return pairs(units) > 0 ? pictureSide(units, () => true) : undefined;
    case 'picture-right': return pairs(units) > 0 ? pictureSide(units, () => false) : undefined;
    case 'zigzag': return pairs(units) > 1 ? pictureSide(units, (pair) => pair % 2 === 0) : undefined;
    case 'split-third': return run.length > 1 ? duos(run, units, [[4, 8]]) : undefined;
    case 'split-two-thirds': return run.length > 1 ? duos(run, units, [[8, 4]]) : undefined;
    case 'feature': return run.length > 2 ? feature(run) : undefined;
    case 'banner': return images > 0 && run.length > 1 ? banner(run) : undefined;
    case 'mosaic': return images > 1 && run.length > 3 ? duos(run, [], MOSAIC) : undefined;
    default: {
      const n = Number(style.slice('grid-'.length));
      const enough = units.every((u) => u.image && u.text) ? units.length >= n : run.length >= n;
      return enough && run.length > 1 ? grid(run, units, n) : undefined;
    }
  }
}

/** The section's runs of blocks a style may hint, between the blocks that stand alone. */
function runsOf<T extends StyleBlock>(blocks: readonly T[]): (T | T[])[] {
  const out: (T | T[])[] = [];
  let run: T[] = [];
  for (const block of blocks) {
    if (!isFixedBlock(block)) {
      run.push(block);
      continue;
    }
    if (run.length > 0) out.push(run);
    run = [];
    out.push(block);
  }
  if (run.length > 0) out.push(run);
  return out;
}

/**
 * A section's blocks in the style, or undefined when the style suits none of its runs. A run the style does not
 * suit keeps its blocks and hints; every block loses its `variant`.
 */
export function applyStyle<T extends StyleBlock>(style: SectionStyle, blocks: readonly T[]): T[] | undefined {
  let applied = false;
  const out = runsOf(blocks).flatMap((part): T[] => {
    if (!Array.isArray(part)) return [withoutVariant(part)];
    const styled = styleRun(style, part);
    if (styled) applied = true;
    return styled ?? part.map(withoutVariant);
  });
  return applied ? out : undefined;
}

/** The styles that suit a section's blocks, in the order of SECTION_STYLES. */
export function stylesFor(blocks: readonly StyleBlock[]): SectionStyle[] {
  return SECTION_STYLES.filter((style) => applyStyle(style, blocks) !== undefined);
}
