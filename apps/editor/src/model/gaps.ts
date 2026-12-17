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

export type Area = Pick<GapRect, 'x' | 'y' | 'width' | 'height'>;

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

/**
 * How far a selected block's chrome reaches outside the block, in screen pixels (canvas.css): the tab above it
 * (24 px tall, 4 px up, with its shadow), the "+" buttons that straddle the other three edges (17 px out, 15 % larger
 * on hover) and the resize dots (9 px out).
 */
export const CHROME_REACH = { top: 30, right: 20, bottom: 20, left: 20 } as const;

/**
 * How wide the tab above a selected block can get, in screen pixels: it never wraps, so above a narrow block it
 * reaches past the block's right edge (the widest label with its buttons measures 260 px; this leaves room).
 */
export const TAB_REACH = 300;

/** The page areas a selected block's chrome covers, in page pixels at `scale`: around the block, and the tab above it. */
export function chromeArea(box: Area, scale: number): Area[] {
  const s = Math.max(scale, 0.01);
  const r = CHROME_REACH;
  const around = { x: box.x - r.left / s, y: box.y - r.top / s, width: box.width + (r.left + r.right) / s, height: box.height + (r.top + r.bottom) / s };
  return [around, { x: around.x, y: around.y, width: TAB_REACH / s, height: r.top / s }];
}

/**
 * `gap` without the parts under `keepOut` (the selected block's chrome): a gap never sits under the chrome, so the
 * chrome's handles and "+" buttons are never covered and the pointer on them never lights a gap. Grow a part's hit
 * zone with the chrome among the obstacles (`hitRect(part, [...boxes, ...keepOut])`) so it stays clear too.
 */
export function outside(gap: GapRect, keepOut: readonly Area[]): GapRect[] {
  return keepOut.length === 0 ? [gap] : clipped(gap, gap.axis === 'x' ? 'y' : 'x', keepOut);
}

/** A gap handle's hit area in screen pixels: this long along the gap, at most this thick across it. */
export const HANDLE = { along: 28, across: 20 } as const;

/**
 * Where a gap's handle sits, in page pixels: at the middle of the hit zone `hit` (of the part inside `range`, the
 * rows on screen, for a strip down the page), `HANDLE` big in screen pixels but never bigger than the hit zone, so a
 * handle stays inside its gap and off every block.
 */
export function handleRect(hit: Area, axis: GapRect['axis'], scale: number, range?: { top: number; bottom: number }): Area {
  const s = Math.max(scale, 0.01);
  const down = axis === 'x';
  const start = down ? hit.y : hit.x;
  const length = down ? hit.height : hit.width;
  const along = Math.min(HANDLE.along / s, length);
  const across = Math.min(HANDLE.across / s, down ? hit.width : hit.height);
  let mid = start + length / 2;
  if (down && range) {
    const top = Math.max(start, range.top);
    const bottom = Math.min(start + length, range.bottom);
    if (bottom > top) mid = (top + bottom) / 2;
  }
  const from = Math.min(Math.max(mid - along / 2, start), start + length - along);
  const cross = (down ? hit.x + hit.width / 2 : hit.y + hit.height / 2) - across / 2;
  return down ? { x: cross, y: from, width: across, height: along } : { x: from, y: cross, width: along, height: across };
}
