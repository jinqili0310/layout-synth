/**
 * The structural rules of a page's composition (SPEC 2.8, 5 and 6.4): align.centre, image.bleed and image.slant.
 * Each depends only on the row and its tier, so it is the same at every width of the tier.
 */
import type { Tier } from '../data';
import type { Block, Box, Composition, Row } from '../types';
import type { Finding } from './structure';

/** Centring, bleed and slant apply from this many columns up; on phones blocks stack (SPEC 2.8). */
export const COMPOSITION_COLUMNS = 8;

/** SPEC 2.8: a row of two or more boxes may be centred under the page's composition. */
export function isCentrable(row: Row, blocks: Map<string, Block>, composition: Composition): boolean {
  if (row.boxes.length < 2) return false;
  if (composition === 'daring') return true;
  const kinds = row.boxes.map((box) => blocks.get(box.block));
  const beside = kinds.some((block, i) => i > 0 && block !== undefined && 'beside' in block && block.beside === true);
  return beside || (composition === 'lively' && kinds.some((block) => block?.kind === 'image'));
}

/** align.centre: a centred row in a tier of fewer than 8 columns, or one its composition does not let centre. */
export function checkCentre(row: Row, tier: Tier, blocks: Map<string, Block>, composition: Composition): Finding[] {
  if (row.align === undefined) return [];
  const first = row.boxes[0]?.block;
  if (tier.columns < COMPOSITION_COLUMNS) {
    return [{ code: 'align.centre', block: first, details: `a centred row in a tier of ${tier.columns} columns` }];
  }
  if (isCentrable(row, blocks, composition)) return [];
  return [{ code: 'align.centre', block: first, details: `the row may not be centred in a ${composition} composition` }];
}

/** The block's `bleed` or `slant` flag, or the composition's default for it (SPEC 2.8). */
function effective(flag: boolean | undefined, composition: Composition): boolean {
  return flag ?? composition === 'daring';
}

/** The `bleed` SPEC 5 derives for a box: the outer columns it touches while its image bleeds in an 8+ column tier. */
export function expectedBleed(box: Box, block: Block, tier: Tier, composition: Composition): Box['bleed'] {
  if (block.kind !== 'image' || tier.columns < COMPOSITION_COLUMNS || !effective(block.bleed, composition)) return undefined;
  const left = box.col === 0;
  const right = box.col + box.span === tier.columns;
  if (left && right) return 'both';
  if (left) return 'left';
  return right ? 'right' : undefined;
}

/** The `slant` SPEC 5 derives for a box: the side facing a neighbour, or the bottom when it is alone. */
export function expectedSlant(row: Row, box: Box, block: Block, context: { tier: Tier; composition: Composition }): Box['slant'] {
  if (block.kind !== 'image' || context.tier.columns < COMPOSITION_COLUMNS || !effective(block.slant, context.composition)) return undefined;
  if (row.boxes.some((other) => other !== box && other.col < box.col)) return 'left';
  return row.boxes.some((other) => other !== box && other.col > box.col) ? 'right' : 'bottom';
}

function describe(value: string | undefined): string {
  return value === undefined ? 'none' : `"${value}"`;
}

/** image.bleed and image.slant for every box of a row. */
export function checkPictures(row: Row, tier: Tier, blocks: Map<string, Block>, composition: Composition): Finding[] {
  const out: Finding[] = [];
  for (const box of row.boxes) {
    const block = blocks.get(box.block);
    if (!block) continue;
    const bleed = expectedBleed(box, block, tier, composition);
    const slant = expectedSlant(row, box, block, { tier, composition });
    const image = block.kind === 'image';
    if (box.bleed !== bleed) {
      const details = image ? `bleed ${describe(box.bleed)}, expected ${describe(bleed)}` : `bleed on a ${block.kind} box`;
      out.push({ code: 'image.bleed', block: box.block, details });
    }
    if (box.slant !== slant) {
      const details = image ? `slant ${describe(box.slant)}, expected ${describe(slant)}` : `slant on a ${block.kind} box`;
      out.push({ code: 'image.slant', block: box.block, details });
    }
  }
  return out;
}

/** The drawn width W' of a box (SPEC 5.1): W plus one margin on each side its `bleed` names. */
export function drawnWidth(box: Box, width: number, margin: number): number {
  const sides = box.bleed === 'both' ? 2 : box.bleed === undefined ? 0 : 1;
  return width + sides * margin;
}
