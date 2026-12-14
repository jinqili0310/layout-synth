/**
 * The grid the author sees (docs/editor/grid.md): the proportion cards, the live summary, the ratio guides the
 * overlay draws and the snap targets of a resize or a beside drop. Every number comes from the frame the layout
 * uses (the solver's own column edges and `splitWidths`), so the overlay and the snapping can't disagree with
 * the solver; a snap only ever becomes a span or beside hint (SPEC 2.6).
 */
import { HINT_MIN_COLUMNS, RATIO_ONE, SPLITS, nominalSpans, preferredSpan, presetFor, splitWidths, type Density, type LaneName, type WidthFrame } from '@layout-synth/layout';
import { heuristicFromKey } from './doc';
import type { PlacedBox, Placement } from './geometry';

export const SPAN_TWELFTHS = 12;

export interface Proportion {
  key: string;
  name: string;
  /** The ratio as the card shows it, e.g. "62 / 38" or "4 : 3". */
  ratio: string;
  description: string;
}

export const PROPORTIONS: readonly Proportion[] = [
  { key: 'golden', name: 'Golden', ratio: '62 / 38', description: 'Strong contrast between big and small.' },
  { key: 'perfect-fifth', name: 'Fifth', ratio: '3 : 2', description: 'Open, with wide columns.' },
  { key: 'augmented-fourth', name: 'Root two', ratio: '√2', description: 'The proportion of A4 paper. Quiet and close-set.' },
  { key: 'perfect-fourth', name: 'Fourth', ratio: '4 : 3', description: 'Even and steady, good for forms.' },
  { key: 'major-third', name: 'Major third', ratio: '5 : 4', description: 'Gentle steps, for long reading.' },
  { key: 'minor-third', name: 'Minor third', ratio: '6 : 5', description: 'The calmest: sizes close together.' },
];

export const DENSITY_CHOICES: readonly { key: Density; label: string; description: string }[] = [
  { key: 'tight', label: 'Tight', description: 'Less space around and between blocks.' },
  { key: 'normal', label: 'Normal', description: 'The spacing the proportion gives.' },
  { key: 'roomy', label: 'Roomy', description: 'More air around and between blocks.' },
];

/** The narrow column's share of a two-way split, 1 / (1 + r), for the card diagram. */
export function narrowShare(key: string): number {
  const r = (presetFor(heuristicFromKey(key)).ratioPowers[1] ?? RATIO_ONE) / RATIO_ONE;
  return 1 / (1 + r);
}

export function proportionName(key: string): string {
  return PROPORTIONS.find((p) => p.key === key)?.name ?? key;
}

/** "12 columns · 32 px gutters · 56 px margins · 24 px between rows · 56 px before a heading". */
export function gridSummary(frame: WidthFrame): string {
  const { tier } = frame;
  const margin = frame.left[0] ?? 0;
  return [
    `${tier.columns} columns`, `${tier.gutter} px gutters`, `${margin} px margins`,
    `${tier.rowGap} px between rows`, `${tier.sectionGap} px before a heading`,
  ].join(' · ');
}

/** Whether span and beside hints count at this frame (SPEC 2.6: from 8 columns). */
export function hintsApply(frame: WidthFrame): boolean {
  return frame.tier.columns >= HINT_MIN_COLUMNS;
}

/** The span hint (twelfths) whose preferred column count in an n-column tier is `columns` (closest to c·12/n). */
export function twelfthsFor(columns: number, n: number): number {
  let best = SPAN_TWELFTHS;
  let bestDistance = Infinity;
  for (let t = 1; t <= SPAN_TWELFTHS; t++) {
    if (preferredSpan(t, n) !== columns) continue;
    const distance = Math.abs(t * n - columns * SPAN_TWELFTHS);
    if (distance < bestDistance) {
      best = t;
      bestDistance = distance;
    }
  }
  return best;
}

export interface Guide {
  lane: LaneName;
  k: number;
  /** Right edge of the first box and left edge of the second (the gutter lies between). */
  x0: number;
  x1: number;
}

/** The guide of split k in a lane, from the solver's own splitWidths (SPEC 3.6). */
export function guideOf(frame: WidthFrame, lane: LaneName, k: number): Guide {
  const x = frame.left[frame.tier.lanes[lane].first] ?? 0;
  const [w0] = splitWidths(frame, lane, k);
  return { lane, k, x0: x + w0, x1: x + w0 + frame.tier.gutter };
}

/** "Golden 62 / 38": the proportion and the two shares (percent) of split k, first box first. */
export function guideLabel(frame: WidthFrame, key: string, k: number): string {
  const rk = (frame.preset.ratioPowers[Math.abs(k)] ?? RATIO_ONE) / RATIO_ONE;
  const wide = Math.round((100 * rk) / (1 + rk));
  const [a, b] = k > 0 ? [wide, 100 - wide] : [100 - wide, wide];
  return `${proportionName(key)}${Math.abs(k) === 2 ? '²' : ''} ${a} / ${b}`;
}

export interface SnapTarget {
  /** Where the dragged edge lands, in page pixels. */
  x: number;
  kind: 'column' | 'guide';
  /** Columns the block would take there, and the span hint that asks for them. */
  columns: number;
  twelfths: number;
  label: string;
}

export interface SnapBox {
  x: number;
  width: number;
  col: number;
  span: number;
}

function laneColumns(frame: WidthFrame, lane: LaneName): { first: number; last: number; n: number } {
  const { first, last } = frame.tier.lanes[lane];
  return { first, last, n: last - first + 1 };
}

function columnTarget(frame: WidthFrame, x: number, columns: number): SnapTarget {
  const n = frame.tier.columns;
  return { x, kind: 'column', columns, twelfths: twelfthsFor(columns, n), label: `${columns} of ${n} columns` };
}

function guideTarget(frame: WidthFrame, x: number, columns: number, key: string, k: number): SnapTarget {
  return { x, kind: 'guide', columns, twelfths: twelfthsFor(columns, frame.tier.columns), label: guideLabel(frame, key, k) };
}

/**
 * Where a resize of `box` (in its row's lane) can land: the column edges it can reach on the dragged side, and
 * the ratio guides of its lane when the box starts (right side) or ends (left side) at the lane edge.
 */
export function resizeTargets(frame: WidthFrame, lane: LaneName, box: SnapBox, side: 'left' | 'right', key: string): SnapTarget[] {
  if (!hintsApply(frame)) return [];
  const { first, last, n } = laneColumns(frame, lane);
  const end = box.col + box.span - 1;
  const targets: SnapTarget[] = [];
  if (side === 'right') {
    for (let c = box.col; c <= last; c++) targets.push(columnTarget(frame, frame.right[c] ?? 0, c - box.col + 1));
    if (box.col === first) for (const k of SPLITS) targets.push(guideTarget(frame, guideOf(frame, lane, k).x0, nominalSpans(n, k, frame.preset.ratioPowers)[0], key, k));
  } else {
    for (let c = first; c <= end; c++) targets.push(columnTarget(frame, frame.left[c] ?? 0, end - c + 1));
    if (end === last) for (const k of SPLITS) targets.push(guideTarget(frame, guideOf(frame, lane, k).x1, nominalSpans(n, k, frame.preset.ratioPowers)[1], key, k));
  }
  return targets;
}

/** The target nearest to x; on a tie the column edge (it comes first). */
export function nearestTarget<T extends { x: number }>(targets: readonly T[], x: number): T | undefined {
  let best: T | undefined;
  for (const t of targets) if (!best || Math.abs(t.x - x) < Math.abs(best.x - x)) best = t;
  return best;
}

export interface SplitTarget {
  /** The first box's right edge, in page pixels. */
  x: number;
  kind: 'column' | 'guide';
  /** Span hints (twelfths) of the first and second box. */
  first: number;
  second: number;
  /** "8 + 4 columns" or "Golden 62 / 38". */
  label: string;
  /** What the dropped block gets beside the left or the right box: "4 of 12 columns", or the guide's label. */
  sideLabel: Readonly<Record<'left' | 'right', string>>;
}

/** Where a beside drop can split a lane in two: every inner column edge and every ratio guide. */
export function splitTargets(frame: WidthFrame, lane: LaneName, key: string): SplitTarget[] {
  if (!hintsApply(frame)) return [];
  const { first, last, n } = laneColumns(frame, lane);
  const total = frame.tier.columns;
  const targets: SplitTarget[] = [];
  for (let c = first; c < last; c++) {
    const a = c - first + 1;
    const sideLabel = { left: `${a} of ${total} columns`, right: `${n - a} of ${total} columns` };
    targets.push({ x: frame.right[c] ?? 0, kind: 'column', first: twelfthsFor(a, total), second: twelfthsFor(n - a, total), label: `${a} + ${n - a} columns`, sideLabel });
  }
  for (const k of SPLITS) {
    const [a, b] = nominalSpans(n, k, frame.preset.ratioPowers);
    const label = guideLabel(frame, key, k);
    targets.push({ x: guideOf(frame, lane, k).x0, kind: 'guide', first: twelfthsFor(a, total), second: twelfthsFor(b, total), label, sideLabel: { left: label, right: label } });
  }
  return targets;
}

/** The split a beside drop at page x on `box` snaps to: the nearest edge of its row's lane; none for headings. */
export function besideSplit(placement: Placement, key: string, box: PlacedBox, x: number): SplitTarget | undefined {
  if (box.kind === 'heading') return undefined;
  const lane = placement.bands.find((b) => b.y === box.y)?.lane ?? 'full';
  return nearestTarget(splitTargets(placement.frame, lane, key), x);
}
