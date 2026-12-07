/** Blocks prepared once per page: measured text, image terms and width bounds, with per-width line caches. */
import { LIMITS, MAX_WIDTH, UNITS_PER_EM } from './data';
import { countLines, measureText, type LineCount, type MeasuredText } from './text';
import type { Block } from './types.generated';

interface Bounds {
  id: string;
  minWidth: number;
  maxWidth: number;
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
}

export type Prepared = PreparedText | PreparedImage;

function prepareBlock(block: Block): Prepared {
  if (block.kind === 'image') {
    return {
      kind: 'image', id: block.id, minWidth: block.minWidth ?? 0, maxWidth: block.maxWidth ?? Number.POSITIVE_INFINITY,
      an: block.aspect[0], ad: block.aspect[1], tolerance: block.cropTolerance ?? LIMITS.image.cropToleranceDefault,
    };
  }
  const bounds = block.kind === 'text' ? { minWidth: block.minWidth ?? 0, maxWidth: block.maxWidth ?? Number.POSITIVE_INFINITY } : { minWidth: 0, maxWidth: Number.POSITIVE_INFINITY };
  const level = block.kind === 'heading' ? block.level : 0;
  return { kind: block.kind, id: block.id, level, ...bounds, text: measureText(block.text), lines: new Map() };
}

export function prepareBlocks(blocks: readonly Block[]): Prepared[] {
  return blocks.map(prepareBlock);
}

/** Line count of a prepared text at a font size and box width, cached per (size, width). */
export function linesAt(item: PreparedText, size: number, width: number): LineCount {
  const overflow = item.text.widest * size > (width - 1) * UNITS_PER_EM;
  if (width < 1 || width > MAX_WIDTH) return { lines: countLines(item.text, size, width).lines, overflow };
  let table = item.lines.get(size);
  if (!table) {
    table = new Int32Array(MAX_WIDTH + 1);
    item.lines.set(size, table);
  }
  let lines = table[width] ?? 0;
  if (lines === 0) {
    lines = countLines(item.text, size, width).lines;
    table[width] = lines;
  }
  return { lines, overflow };
}
