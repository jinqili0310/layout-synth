/**
 * The grid overlay (docs/editor/grid.md), in page pixels inside the scaled page: margins, column strips and the
 * gutters between them, lane edges, dashed ratio guides, and hatched row and section gaps with their px values.
 * Everything is read from the placement's frame and rows, the same objects the boxes are positioned with, so the
 * overlay can't drift from the solver. Preview and Download never draw it.
 */
import type { LaneName } from '@layout-synth/layout';
import type { Placement } from '../model/geometry';
import { guideOf, type Guide } from '../model/grid';
import { PAGE_PADDING } from '../export/types';

export interface GridOverlayProps {
  placement: Placement;
  pageHeight: number;
  scale: number;
  /** The page range (content pixels) worth drawing gap bands for. */
  top: number;
  bottom: number;
}

const LANES: readonly LaneName[] = ['text', 'wide', 'full'];

/** k = ±1 for every lane that holds a row at this width, plus the split of every ratio row. */
function guidesOf(placement: Placement): Guide[] {
  const keys = new Set<string>();
  for (const band of placement.bands) {
    keys.add(`${band.lane}:1`).add(`${band.lane}:-1`);
    if (band.split !== undefined) keys.add(`${band.lane}:${band.split}`);
  }
  if (placement.frame.tier.columns < 8) return [];
  return [...keys].map((key) => {
    const [lane, k] = key.split(':');
    return guideOf(placement.frame, lane as LaneName, Number(k));
  });
}

/** Behind the boxes: margins, columns and gaps. */
export function GridUnderlay({ placement, pageHeight, scale, top, bottom }: GridOverlayProps) {
  const { frame } = placement;
  const columns = Array.from(frame.left, (x, i) => ({ x, w: (frame.right[i] ?? x) - x }));
  const x0 = frame.left[0] ?? 0;
  const x1 = frame.right[frame.right.length - 1] ?? placement.w;
  const label = { fontSize: Math.max(10, Math.round(11 / Math.max(scale, 0.05))) };
  const gaps = placement.bands.filter((b) => b.gap > 0 && b.y >= top && b.y - b.gap <= bottom);
  return (
    <div className="grid-overlay" data-testid="grid-overlay" data-columns={frame.tier.columns} data-gutter={frame.tier.gutter} data-margin={x0} aria-hidden="true">
      <div className="grid-margin" style={{ left: 0, width: x0, height: pageHeight }} />
      <div className="grid-margin" style={{ left: x1, width: placement.w - x1, height: pageHeight }} />
      {columns.map((c, i) => <div key={i} className="grid-col" data-testid="grid-col" data-x={c.x} data-w={c.w} style={{ left: c.x, width: c.w, height: pageHeight }} />)}
      {gaps.map((b) => (
        <div
          key={b.y} className={b.section ? 'grid-gap section' : 'grid-gap'} data-testid="grid-gap" data-y={b.y - b.gap} data-gap={b.gap} data-kind={b.section ? 'section' : 'row'}
          style={{ left: x0, width: x1 - x0, top: PAGE_PADDING + b.y - b.gap, height: b.gap }}
        >
          <span style={label}>{`${b.gap} px`}</span>
        </div>
      ))}
    </div>
  );
}

/** Over the boxes: lane edges and ratio guides, as thin lines. */
export function GridLines({ placement, pageHeight, scale }: GridOverlayProps) {
  const { frame } = placement;
  const line = Math.max(1, 1 / Math.max(scale, 0.05));
  const lanes = LANES.map((lane) => ({ lane, x0: frame.left[frame.tier.lanes[lane].first] ?? 0, x1: frame.right[frame.tier.lanes[lane].last] ?? 0 }));
  return (
    <div className="grid-overlay lines" aria-hidden="true">
      {lanes.map((l) => (
        <div key={l.lane} className="grid-lane" data-testid="grid-lane" data-lane={l.lane} data-x0={l.x0} data-x1={l.x1} style={{ left: l.x0, width: l.x1 - l.x0, height: pageHeight, borderWidth: `0 ${line}px` }} />
      ))}
      {guidesOf(placement).map((g) => (
        <div
          key={`${g.lane}:${g.k}`} className="grid-guide" data-testid="grid-guide" data-lane={g.lane} data-k={g.k} data-x0={g.x0} data-x1={g.x1}
          style={{ left: g.x0, width: g.x1 - g.x0, height: pageHeight, borderWidth: `0 ${line}px` }}
        />
      ))}
    </div>
  );
}
