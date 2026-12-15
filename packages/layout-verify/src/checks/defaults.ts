/**
 * The `default.lane` rule (SPEC 3.7 and 6.4 to 6.5), written from the spec: in a tier of 8 or more columns, a row
 * whose only box is a block with no span hint, and that is not a heading, menu bar or footer, is in the default
 * lane of the block's kind. An image whose default is `wide` may instead be in the `text` lane, but only at widths
 * where no box spanning the whole `wide` lane could hold it alone under the size rules of 6.5.
 */
import { LIMITS, type LaneName, type Tier } from '../data';
import type { Block, Row } from '../types';
import type { Emit, WidthContext } from './geometry';
import type { Finding } from './structure';

/** The rule binds from this many columns up; on phones blocks stack (SPEC 3.7). */
export const DEFAULT_LANE_COLUMNS = 8;

/** SPEC 3.7, kept as lane lists: every kind not named here takes the `text` lane. */
const FULL_KINDS: ReadonlySet<string> = new Set(['divider', 'banner', 'heading', 'menu', 'footer']);
const WIDE_KINDS: ReadonlySet<string> = new Set(['image', 'chart', 'form', 'steps', 'buttons', 'hero']);

/**
 * Kinds with a stand-alone rule of their own (heading.row, alone.row); default.lane does not judge them. A divider
 * or banner is judged by alone.row while it has no span, and by no lane rule once it has one.
 */
const OWN_RULE: ReadonlySet<string> = new Set(['heading', 'menu', 'footer', 'divider', 'banner']);

export function laneOfKind(kind: string): LaneName {
  if (FULL_KINDS.has(kind)) return 'full';
  return WIDE_KINDS.has(kind) ? 'wide' : 'text';
}

/** The block the rule binds in this row and tier, or undefined when it binds none. */
function bound(row: Row, columns: number, block: Block | undefined): Block | undefined {
  if (!block || row.boxes.length !== 1 || columns < DEFAULT_LANE_COLUMNS || OWN_RULE.has(block.kind)) return undefined;
  return 'span' in block && block.span !== undefined ? undefined : block;
}

/** Structural part, the same at every width of a tier: the row's lane is the default, or text for a wide image. */
export function checkDefaultLane(row: Row, tier: Tier, blocks: Map<string, Block>): Finding[] {
  const block = bound(row, tier.columns, blocks.get(row.boxes[0]?.block ?? ''));
  if (!block) return [];
  const lane = laneOfKind(block.kind);
  if (row.lane === lane || (block.kind === 'image' && lane === 'wide' && row.lane === 'text')) return [];
  return [{ code: 'default.lane', block: block.id, details: `a lone ${block.kind} with no span is in the ${row.lane} lane, its default lane is ${lane}` }];
}

/** Whether an image box `width` px wide has some row height passing clip.width, clip.crop, cap.image and align.baseline. */
function imageFits(block: Block & { kind: 'image' }, width: number, ctx: WidthContext): boolean {
  if (width < (block.minWidth ?? 0) || (block.maxWidth !== undefined && width > block.maxWidth)) return false;
  const an = block.aspect[0] ?? 0;
  const ad = block.aspect[1] ?? 0;
  const t = block.cropTolerance ?? LIMITS.image.cropToleranceDefault;
  const scaled = 100 * ad * width;
  // The least height with scaled <= (100 + t) * an * h, raised to a multiple of the baseline.
  const least = Math.ceil(scaled / ((100 + t) * an));
  const h = Math.ceil(least / ctx.baseline) * ctx.baseline;
  return h <= ctx.cap && (100 - t) * an * h <= scaled;
}

/** Per-width part: an image in the text lane in place of `wide` is wrong at a width where it fits the wide lane. */
export function checkDefaultImage(row: Row, block: Block | undefined, ctx: WidthContext, emit: Emit): void {
  const image = bound(row, ctx.tier.columns, block);
  if (!image || image.kind !== 'image' || row.lane !== 'text' || laneOfKind('image') !== 'wide') return;
  const { first, last } = ctx.tier.lanes.wide;
  const width = (ctx.grid.right[last] ?? 0) - (ctx.grid.left[first] ?? 0);
  if (imageFits(image, width, ctx)) emit('default.lane', image.id, `the image is in the text lane, but fits alone in the ${width} px wide lane`);
}
