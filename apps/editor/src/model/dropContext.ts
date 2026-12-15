/**
 * The facts a drop judgement needs about the current page (dropJudge.ts), and the cues a beside drop shows: the
 * target row, the split points of its lane, the snapped split and where the dropped block would sit.
 */
import type { LaneName } from '@layout-synth/layout';
import type { EditorDoc } from './doc';
import type { DropContext, DropSubject, DropTarget } from './dropJudge';
import type { Placement } from './geometry';
import { besideSplit, hintsApply, splitTargets } from './grid';
import { standsAlone } from './dropRules';
import { blockName, contentLabel } from './labels';
import { sectionKeys, START_SECTION } from './sections';
import { isSiteId, SITE_FOOTER, SITE_TOP } from './site';

export function dropContextOf(doc: EditorDoc, placement: Placement, key: string, pad: number): DropContext {
  const names = new Map(doc.blocks.map((b) => [b.id, b]));
  const sections = sectionKeys(doc.blocks);
  const name = (id: string): string => {
    const block = names.get(id);
    return block ? blockName(block) : 'this block';
  };
  return {
    boxes: placement.boxes, width: placement.w, height: placement.height, pad,
    hintsApply: hintsApply(placement.frame),
    splitAt: (box, x) => besideSplit(placement, key, box, x),
    outline: (box, side, split) => besideCues(placement, key, { id: box.id, where: 'before', side, split })?.ghost ?? { x0: box.x, x1: box.x + box.width },
    order: doc.blocks.map((b) => b.id),
    name,
    section: (id) => sections.get(id) ?? START_SECTION,
    sectionName: (k) => {
      const heading = names.get(k);
      if (k === SITE_TOP) return 'the top of every page';
      if (k === SITE_FOOTER) return 'the footer of every page';
      return k === START_SECTION || !heading ? 'the top of the page' : `the section "${contentLabel(heading)}"`;
    },
    pinned: new Set(doc.blocks.filter((b) => isSiteId(b.id)).map((b) => b.id)),
  };
}

export interface BesideCues {
  row: { y: number; height: number; lane: LaneName };
  marks: { x: number; kind: 'column' | 'guide' }[];
  snap: { x: number; kind: 'column' | 'guide' };
  ghost: { x0: number; x1: number; y: number; height: number };
}

/** The cues of a beside drop target; undefined for a drop above or below a block. */
export function besideCues(placement: Placement, key: string, target: DropTarget): BesideCues | undefined {
  const box = placement.boxes.find((b) => b.id === target.id);
  const { split, side } = target;
  if (!box || !split || !side) return undefined;
  const band = placement.bands.find((b) => b.y === box.y);
  const lane = band?.lane ?? 'full';
  const { frame } = placement;
  const { first, last } = frame.tier.lanes[lane];
  const left = frame.left[first] ?? 0;
  const right = frame.right[last] ?? placement.w;
  const [x0, x1] = side === 'left' ? [left, split.x] : [split.x + frame.tier.gutter, right];
  return {
    row: { y: box.y, height: band?.height ?? box.height, lane },
    marks: splitTargets(frame, lane, key).map((t) => ({ x: t.x, kind: t.kind })),
    snap: { x: split.x, kind: split.kind },
    ghost: { x0, x1, y: box.y, height: box.height },
  };
}

/**
 * The drop subject for a block on the page: whether it stands alone, and whether it asks to sit beside. The site's
 * top and footer are not moved on a page, so they have none.
 */
export function dropSubjectOf(doc: EditorDoc, id: string): DropSubject | undefined {
  const block = doc.blocks.find((b) => b.id === id);
  if (!block || isSiteId(block.id)) return undefined;
  return { id, alone: standsAlone(block.kind), beside: 'beside' in block && block.beside === true };
}
