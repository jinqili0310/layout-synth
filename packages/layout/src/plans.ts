/**
 * The candidate placements of a row (docs/layout/COST.md 1): per lane, every composition of its columns into
 * spans and, at 8 and 12 columns, the ratio rows of SPEC 3.6, each with its static cost.
 */
import { MAX_ROW_BOXES, WEIGHTS, harmonyCost, laneCost, type CostProfile } from './cost';
import { LANE_ORDER, type LaneName } from './data';
import type { WidthFrame } from './frame';
import { SPLITS, nominalSpans, ratioTier } from './ratio';

const COMPOSITIONS = new Map<number, readonly (readonly number[])[]>();

function compose(total: number, parts: number): number[][] {
  if (parts === 1) return [[total]];
  const out: number[][] = [];
  for (let first = 1; first <= total - parts + 1; first++) {
    for (const rest of compose(total - first, parts - 1)) out.push([first, ...rest]);
  }
  return out;
}

/** Every way to write `total` columns as `parts` positive spans, in lexicographic order. */
export function compositions(total: number, parts: number): readonly (readonly number[])[] {
  const key = total * 16 + parts;
  const cached = COMPOSITIONS.get(key);
  if (cached) return cached;
  const made = compose(total, parts);
  COMPOSITIONS.set(key, made);
  return made;
}

/** The cached spans array of a two-box composition, so equal spans are one object (keyed.ts spansId). */
export function pairSpans(spans: readonly [number, number]): readonly number[] {
  const total = spans[0] + spans[1];
  return compositions(total, 2)[spans[0] - 1] ?? spans;
}

/** Lanes in tie-break order, skipping a lane whose columns repeat an earlier one (all three, at 4 columns). */
export function distinctLanes(frame: WidthFrame): LaneName[] {
  const seen = new Set<string>();
  return LANE_ORDER.filter((name) => {
    const { first, last } = frame.tier.lanes[name];
    const key = `${first}-${last}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** The ratio weight of a row on columns: per adjacent pair, at 8 and 12 columns (COST 1.3). */
export function ratioCost(boxes: number, columns: number): number {
  return ratioTier(columns) ? WEIGHTS.ratio * Math.max(0, boxes - 1) : 0;
}

/** Static cost of a placement: row, lane, harmony and ratio (a ratio row pays neither of the last two). */
export function placementCost(profile: CostProfile, lane: LaneName, spans: readonly number[], split: number, frame: WidthFrame): number {
  const base = profile.row + laneCost(profile, lane);
  if (split !== 0) return base;
  return base + harmonyCost(spans, frame.preset.split) + ratioCost(spans.length, frame.tier.columns);
}

export interface Composition {
  spans: readonly number[];
  /** 0 on columns, else the ratio row's split (SPEC 3.6). */
  split: number;
  /** Row, lane, harmony and ratio cost: constant within a tier. */
  fixed: number;
}

export interface LanePlan {
  lane: LaneName;
  first: number;
  columns: number;
  /** Placements of k boxes (index k), in tie-break order, and the least `fixed` among them. */
  byCount: readonly (readonly Composition[])[];
  leastFixed: readonly number[];
}

const LANE_PLANS = new WeakMap<CostProfile, WeakMap<WidthFrame['tier'], readonly LanePlan[]>>();

function placements(frame: WidthFrame, profile: CostProfile, lane: LaneName, columns: number, count: number): Composition[] {
  if (count > columns) return [];
  const list = compositions(columns, count).map((spans) => ({ spans, split: 0, fixed: placementCost(profile, lane, spans, 0, frame) }));
  if (count !== 2 || !ratioTier(frame.tier.columns)) return list;
  for (const split of SPLITS) {
    const spans = pairSpans(nominalSpans(columns, split, frame.preset.ratioPowers));
    list.push({ spans, split, fixed: placementCost(profile, lane, spans, split, frame) });
  }
  return list;
}

/**
 * Per cost profile and tier (each tier belongs to one preset, so its split and ratio are fixed): every
 * candidate placement and its static cost.
 */
export function lanePlans(frame: WidthFrame, profile: CostProfile = frame.profile): readonly LanePlan[] {
  const byTier = LANE_PLANS.get(profile) ?? new WeakMap<WidthFrame['tier'], readonly LanePlan[]>();
  LANE_PLANS.set(profile, byTier);
  const cached = byTier.get(frame.tier);
  if (cached) return cached;
  const plans = distinctLanes(frame).map((lane): LanePlan => {
    const { first, last } = frame.tier.lanes[lane];
    const columns = last - first + 1;
    const byCount: Composition[][] = [[]];
    const leastFixed = [Number.POSITIVE_INFINITY];
    for (let k = 1; k <= MAX_ROW_BOXES; k++) {
      const list = placements(frame, profile, lane, columns, k);
      byCount.push(list);
      leastFixed.push(list.reduce((least, c) => Math.min(least, c.fixed), Number.POSITIVE_INFINITY));
    }
    return { lane, first, columns, byCount, leastFixed };
  });
  byTier.set(frame.tier, plans);
  return plans;
}
