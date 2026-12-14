/**
 * Where the page's gaps are (docs/editor/spacing.md): the margins, the gutter between blocks side by side, the
 * gaps between rows and the gaps before sections, each as a rectangle in page coordinates (x from the page's
 * left edge, y from the top of the content). Taken from the placement the canvas draws, so a chip always sits
 * on the gap the solver left; `columnGutters` are the column gaps of the frame, drawn when the gutter is lit.
 * A gap is only ever empty space: every rectangle is clipped around the boxes, so no chip or hit zone covers a block.
 */
import type { SpacingRole } from '@layout-synth/layout';
import type { Placement } from './geometry';

export interface GapRect {
  key: string;
  role: SpacingRole;
  x: number;
  y: number;
  width: number;
  height: number;
  /** The way a drag resizes it, and the sign that makes it bigger. */
  axis: 'x' | 'y';
  grow: 1 | -1;
}

type Area = Pick<GapRect, 'x' | 'y' | 'width' | 'height'>;

/**
 * The parts of `rect` no box covers. A strip that runs down the page (`along` 'y': a margin, a column gutter, the
 * gap beside a box) loses the vertical range of every box that overlaps it, so it splits around a full-width block;
 * a strip across the page (`along` 'x': a row gap) loses the horizontal ranges. Pieces under 1 px are dropped.
 */
export function freeParts<T extends Area>(rect: T, along: 'x' | 'y', boxes: readonly Area[]): T[] {
  const y = along === 'y';
  const start = y ? rect.y : rect.x;
  const end = start + (y ? rect.height : rect.width);
  const cuts: [number, number][] = [];
  for (const b of boxes) {
    const across = y ? Math.min(rect.x + rect.width, b.x + b.width) - Math.max(rect.x, b.x) : Math.min(rect.y + rect.height, b.y + b.height) - Math.max(rect.y, b.y);
    if (across <= 0) continue;
    const b0 = Math.max(start, y ? b.y : b.x);
    const b1 = Math.min(end, (y ? b.y + b.height : b.x + b.width));
    if (b1 > b0) cuts.push([b0, b1]);
  }
  cuts.sort((a, b) => a[0] - b[0]);
  const out: T[] = [];
  let at = start;
  const piece = (from: number, to: number) => {
    if (to - from >= 1) out.push(y ? { ...rect, y: from, height: to - from } : { ...rect, x: from, width: to - from });
  };
  for (const [c0, c1] of cuts) {
    piece(at, c0);
    at = Math.max(at, c1);
  }
  piece(at, end);
  return out;
}

/** `freeParts` of a gap, keyed `<key>`, `<key>~1`, `<key>~2`... so the first piece keeps the gap's own key. */
function clipped(gap: GapRect, along: 'x' | 'y', boxes: readonly Area[]): GapRect[] {
  return freeParts(gap, along, boxes).map((g, i) => (i === 0 ? g : { ...g, key: `${gap.key}~${i}` }));
}

function marginGaps(p: Placement): GapRect[] {
  if (p.height <= 0) return [];
  const x0 = p.frame.left[0] ?? 0;
  const n = p.frame.tier.columns;
  const x1 = p.frame.right[n - 1] ?? p.w;
  return [
    ...clipped({ key: 'margin-left', role: 'margin', x: 0, y: 0, width: x0, height: p.height, axis: 'x', grow: 1 }, 'y', p.boxes),
    ...clipped({ key: 'margin-right', role: 'margin', x: x1, y: 0, width: p.w - x1, height: p.height, axis: 'x', grow: -1 }, 'y', p.boxes),
  ];
}

function rowGaps(p: Placement): GapRect[] {
  const x0 = p.frame.left[0] ?? 0;
  const out: GapRect[] = [];
  p.bands.forEach((band, r) => {
    if (r === 0 || band.gap <= 0) return;
    const role: SpacingRole = band.section ? 'sectionGap' : 'rowGap';
    out.push(...clipped({ key: `${role}-${r}`, role, x: x0, y: band.y - band.gap, width: p.frame.contentWidth, height: band.gap, axis: 'y', grow: 1 }, 'x', p.boxes));
  });
  return out;
}

/**
 * The gutter between two boxes side by side, paired by geometry: for each box, the nearest box to its right whose
 * vertical range overlaps it, with no box in between; the gap covers only the rows both share.
 */
function besideGaps(p: Placement): GapRect[] {
  const out: GapRect[] = [];
  for (const a of p.boxes) {
    const right = a.x + a.width;
    let b: (typeof p.boxes)[number] | undefined;
    for (const c of p.boxes) {
      const shared = Math.min(a.y + a.height, c.y + c.height) - Math.max(a.y, c.y);
      if (c === a || shared < 1 || c.x < right) continue;
      if (!b || c.x < b.x) b = c;
    }
    if (!b || b.x - right < 1) continue;
    const y = Math.max(a.y, b.y);
    const gap: GapRect = { key: `gutter-${b.id}`, role: 'gutter', x: right, y, width: b.x - right, height: Math.min(a.y + a.height, b.y + b.height) - y, axis: 'x', grow: 1 };
    out.push(...clipped(gap, 'y', p.boxes));
  }
  return out;
}

/** Every gap a chip can stand on, top to bottom (margins first). */
export function pageGaps(p: Placement): GapRect[] {
  return [...marginGaps(p), ...besideGaps(p), ...rowGaps(p)];
}

/** The gaps between the frame's columns, down the page wherever no box covers them. */
export function columnGutters(p: Placement): GapRect[] {
  const out: GapRect[] = [];
  const { left, right } = p.frame;
  for (let i = 1; i < left.length; i++) {
    const x = right[i - 1] ?? 0;
    const width = (left[i] ?? 0) - x;
    if (width > 0 && p.height > 0) out.push(...clipped({ key: `column-${i}`, role: 'gutter', x, y: 0, width, height: p.height, axis: 'x', grow: 1 }, 'y', p.boxes));
  }
  return out;
}

/** The gap `gap` drawn at another size `value` (a drag's ghost): it grows from its start edge. */
export function resized(gap: GapRect, value: number): GapRect {
  if (gap.axis === 'y') return { ...gap, height: value };
  if (gap.grow < 0) return { ...gap, x: gap.x + gap.width - value, width: value };
  return { ...gap, width: value };
}

/** Free room before and after the gap along its axis, up to the nearest box that shares its cross extent. */
function room(gap: GapRect, boxes: readonly Area[]): { before: number; after: number } {
  const y = gap.axis === 'y';
  const start = y ? gap.y : gap.x;
  const end = start + (y ? gap.height : gap.width);
  let before = Infinity;
  let after = Infinity;
  for (const b of boxes) {
    const cross = y ? Math.min(gap.x + gap.width, b.x + b.width) - Math.max(gap.x, b.x) : Math.min(gap.y + gap.height, b.y + b.height) - Math.max(gap.y, b.y);
    if (cross <= 0) continue;
    const b0 = y ? b.y : b.x;
    const b1 = b0 + (y ? b.height : b.width);
    if (b1 <= start + 0.5) before = Math.min(before, start - b1);
    else if (b0 >= end - 0.5) after = Math.min(after, b0 - end);
  }
  return { before: Math.max(0, before), after: Math.max(0, after) };
}

/**
 * Where a gap can be grabbed, in page pixels: the gap itself, grown towards `min` screen pixels only into free
 * space, so a hit zone never covers a block (a thin gap between two blocks stays thin; blocks win).
 */
export function hitRect(gap: GapRect, boxes: readonly Area[], scale: number, min = 8): GapRect {
  const size = gap.axis === 'y' ? gap.height : gap.width;
  const extra = min / Math.max(scale, 0.01) - size;
  if (extra <= 0) return gap;
  const free = room(gap, boxes);
  let before = Math.min(extra / 2, free.before);
  const after = Math.min(extra - before, free.after);
  before = Math.min(extra - after, free.before);
  return gap.axis === 'y' ? { ...gap, y: gap.y - before, height: gap.height + before + after } : { ...gap, x: gap.x - before, width: gap.width + before + after };
}
