/**
 * Where the page's gaps are (docs/editor/spacing.md): the margins, the gutter between blocks side by side, the
 * gaps between rows and the gaps before sections, each as a rectangle in page coordinates (x from the page's
 * left edge, y from the top of the content). Taken from the placement the canvas draws, so a chip always sits
 * on the gap the solver left; `columnGutters` are the column gaps of the frame, drawn when the gutter is lit.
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

function marginGaps(p: Placement): GapRect[] {
  const x0 = p.frame.left[0] ?? 0;
  const n = p.frame.tier.columns;
  const x1 = p.frame.right[n - 1] ?? p.w;
  const height = Math.max(p.height, 1);
  return [
    { key: 'margin-left', role: 'margin', x: 0, y: 0, width: x0, height, axis: 'x', grow: 1 },
    { key: 'margin-right', role: 'margin', x: x1, y: 0, width: p.w - x1, height, axis: 'x', grow: -1 },
  ];
}

function rowGaps(p: Placement): GapRect[] {
  const x0 = p.frame.left[0] ?? 0;
  const out: GapRect[] = [];
  p.bands.forEach((band, r) => {
    if (r === 0 || band.gap <= 0) return;
    const role: SpacingRole = band.section ? 'sectionGap' : 'rowGap';
    out.push({ key: `${role}-${r}`, role, x: x0, y: band.y - band.gap, width: p.frame.contentWidth, height: band.gap, axis: 'y', grow: 1 });
  });
  return out;
}

function besideGaps(p: Placement): GapRect[] {
  const out: GapRect[] = [];
  for (let i = 1; i < p.boxes.length; i++) {
    const a = p.boxes[i - 1];
    const b = p.boxes[i];
    if (!a || !b || a.y !== b.y) continue;
    const x = a.x + a.width;
    if (b.x <= x) continue;
    out.push({ key: `gutter-${b.id}`, role: 'gutter', x, y: a.y, width: b.x - x, height: Math.max(a.height, b.height), axis: 'x', grow: 1 });
  }
  return out;
}

/** Every gap a chip can stand on, top to bottom (margins first). */
export function pageGaps(p: Placement): GapRect[] {
  return [...marginGaps(p), ...besideGaps(p), ...rowGaps(p)];
}

/** The gaps between the frame's columns, over the whole content height. */
export function columnGutters(p: Placement): GapRect[] {
  const out: GapRect[] = [];
  const { left, right } = p.frame;
  for (let i = 1; i < left.length; i++) {
    const x = right[i - 1] ?? 0;
    const width = (left[i] ?? 0) - x;
    if (width > 0) out.push({ key: `column-${i}`, role: 'gutter', x, y: 0, width, height: Math.max(p.height, 1), axis: 'x', grow: 1 });
  }
  return out;
}

/** The gap `gap` drawn at another size `value` (a drag's ghost): it grows from its start edge. */
export function resized(gap: GapRect, value: number): GapRect {
  if (gap.axis === 'y') return { ...gap, height: value };
  if (gap.key === 'margin-right') return { ...gap, x: gap.x + gap.width - value, width: value };
  return { ...gap, width: value };
}
