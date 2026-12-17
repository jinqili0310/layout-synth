/**
 * Every place a moved block may go, drawn faintly from the moment the move starts (docs/editor/grid.md, "Moving
 * blocks"): the column grid of each section (only in the space between blocks, never over one), a thin line for each place between blocks (a heavier one where a
 * section starts), and a dashed outline of the columns the block would take beside a block, with its label. The
 * target under the pointer is highlighted. The list comes from model/dropJudge.ts `legalTargets`, the same rules
 * that judge the drop, so a target shown always drops and every allowed drop is shown.
 */
import type { WidthFrame } from '@layout-synth/layout';
import { memo, useMemo } from 'react';
import type { LegalTarget, SectionArea } from '../model/dropJudge';
import { freeParts } from '../model/gaps';
import type { PlacedBox } from '../model/geometry';

export interface TargetMapProps {
  frame: WidthFrame;
  scale: number;
  /** Content pixels to container pixels: the content starts `pad` below the stage's top. */
  pad: number;
  targets: readonly LegalTarget[];
  sections: readonly SectionArea[];
  /** The page's boxes: the column grid is drawn only in the space between them, never over a block. */
  boxes: readonly PlacedBox[];
  active: string | undefined;
  /** Only targets between these content y are drawn (undefined: all), so long pages stay fast. */
  range?: { top: number; bottom: number };
}

const SECTION_REACH = 12;

function inRange(t: LegalTarget, range: TargetMapProps['range']): boolean {
  if (!range) return true;
  const [y0, y1] = t.kind === 'slot' ? [t.line.y, t.line.y] : [t.outline.y, t.outline.y + t.outline.height];
  return y1 >= range.top && y0 <= range.bottom;
}

type GridProps = Pick<TargetMapProps, 'frame' | 'scale' | 'pad' | 'boxes'> & { area: SectionArea };

function sameGrid(a: GridProps, b: GridProps): boolean {
  return a.frame === b.frame && a.scale === b.scale && a.pad === b.pad && a.boxes === b.boxes && a.area.key === b.area.key && a.area.top === b.area.top && a.area.bottom === b.area.bottom;
}

// Memoized: the pointer moving changes only which target is active, so the grids are not redrawn (docs/editor/grid.md, "Live drag").
const SectionGrid = memo(function SectionGrid({ frame, scale, pad, area, boxes }: GridProps) {
  const { first, last } = frame.tier.lanes.full;
  const reach = SECTION_REACH / scale;
  const y0 = area.top - reach;
  const cols = [];
  for (let c = first; c <= last; c++) {
    const x = frame.left[c] ?? 0;
    const strip = { x, y: y0, width: (frame.right[c] ?? x) - x, height: area.bottom - area.top + 2 * reach };
    cols.push(...freeParts(strip, 'y', boxes));
  }
  return (
    <div className="cue-band" data-testid="cue-band" data-key={area.key} style={{ top: (y0 + pad) * scale, height: (area.bottom - area.top + 2 * reach) * scale }}>
      {cols.map((c) => (
        <i key={`${c.x}:${c.y}`} className="band-col" data-testid="band-col" style={{ left: c.x * scale, width: c.width * scale, top: (c.y - y0) * scale, height: c.height * scale }} />
      ))}
    </div>
  );
}, sameGrid);

const Target = memo(function Target({ t, scale, pad, active }: { t: LegalTarget; scale: number; pad: number; active: boolean }) {
  const on = active ? ' active' : '';
  if (t.kind === 'slot') {
    const { x0, x1, y } = t.line;
    return (
      <i
        className={`drop-slot${t.section ? ' section' : ''}${on}`} data-testid="drop-slot" data-key={t.key} data-active={active} data-section={t.section}
        data-x0={x0} data-x1={x1} data-y={y} style={{ left: x0 * scale, width: (x1 - x0) * scale, top: (y + pad) * scale }}
      />
    );
  }
  const { x0, x1, y, height } = t.outline;
  const z = t.zone;
  const right = t.target.side === 'right';
  // The label sits in the drop zone (the block's side quarter), which no other target shares; outlines can overlap.
  const at = { top: (z.y0 + pad) * scale, maxWidth: (z.x1 - z.x0) * scale, ...(right ? { right: `calc(100% - ${z.x1 * scale}px)` } : { left: z.x0 * scale }) };
  return (
    <>
      <div
        className={`drop-spot${on}`} data-testid="drop-spot" data-key={t.key} data-active={active} data-label={t.label}
        data-x0={x0} data-x1={x1} style={{ left: x0 * scale, width: (x1 - x0) * scale, top: (y + pad) * scale, height: height * scale }}
      />
      <span className={`drop-spot-label${on}`} style={at}>{t.target.split?.sideLabel[t.target.side ?? 'left']}</span>
    </>
  );
});

export function TargetMap(props: TargetMapProps) {
  const { scale, pad, active } = props;
  const { targets, range } = props;
  const shown = useMemo(() => targets.filter((t) => inRange(t, range)), [targets, range]);
  return (
    <div className="target-map" data-testid="target-map" data-total={props.targets.length} data-shown={shown.length} aria-hidden="true">
      {props.sections.map((area) => <SectionGrid key={area.key} frame={props.frame} scale={scale} pad={pad} area={area} boxes={props.boxes} />)}
      {shown.map((t) => <Target key={t.key} t={t} scale={scale} pad={pad} active={t.key === active} />)}
    </div>
  );
}
