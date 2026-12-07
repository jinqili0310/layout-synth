/** The frame at one viewport width (SPEC 3): tier, content width, column edges, lanes and the image cap. */
import { MAX_WIDTH, MIN_WIDTH, imageCap, type Lane, type LaneName, type PresetData, type TierData } from './data';
import { LayoutError } from './errors';
import type { Frame } from './types.generated';

export interface WidthFrame {
  w: number;
  preset: PresetData;
  tier: TierData;
  contentWidth: number;
  /** Left edge L(i) and exclusive right edge R(i) of each column (SPEC 3.2). */
  left: Int32Array;
  right: Int32Array;
  /** Image height cap (SPEC 7). */
  cap: number;
}

export function requireWidth(w: number): void {
  if (!Number.isInteger(w) || w < MIN_WIDTH || w > MAX_WIDTH) {
    throw new LayoutError('layout.invalid-width', `width ${w} is not an integer in ${MIN_WIDTH}..${MAX_WIDTH}`);
  }
}

function tierAt(preset: PresetData, w: number): TierData {
  const tier = preset.tiers.find((t) => t.minWidth <= w && w <= t.maxWidth);
  if (!tier) throw new LayoutError('layout.data', `preset ${preset.key} has no tier containing width ${w}`);
  return tier;
}

export function frameAt(preset: PresetData, w: number): WidthFrame {
  requireWidth(w);
  const tier = tierAt(preset, w);
  const n = tier.columns;
  const g = tier.gutter;
  const contentWidth = Math.min(w - 2 * tier.margin, preset.maxContentWidth);
  const x0 = Math.floor((w - contentWidth) / 2);
  const shared = contentWidth - (n - 1) * g;
  const left = new Int32Array(n);
  const right = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    left[i] = x0 + i * g + Math.floor((i * shared) / n);
    right[i] = x0 + i * g + Math.floor(((i + 1) * shared) / n);
  }
  return { w, preset, tier, contentWidth, left, right, cap: imageCap(w) };
}

/** Width of a box on columns col to col + span - 1 (SPEC 5.1). */
export function boxWidth(frame: WidthFrame, col: number, span: number): number {
  return (frame.right[col + span - 1] ?? 0) - (frame.left[col] ?? 0);
}

export function laneOf(frame: WidthFrame, name: LaneName): Lane {
  return frame.tier.lanes[name];
}

/** The layout/1 frame object, keys in canonical order (SPEC 5.2). */
export function frameRecord(frame: WidthFrame): Frame {
  const { tier } = frame;
  return {
    columns: tier.columns, margin: tier.margin, gutter: tier.gutter,
    rowGap: tier.rowGap, sectionGap: tier.sectionGap, baseline: frame.preset.baseline,
  };
}
