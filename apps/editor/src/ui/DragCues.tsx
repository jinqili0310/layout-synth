/**
 * What a drag shows (docs/editor/grid.md, "Snapping cues"): only while a block is resized or moved, and only for
 * the row being edited. The lane's columns are faint strips, every place the edge can snap to is a faint line
 * (dashed for ratio guides), the snap target is a strong line, and a ghost outline sits where the block will go.
 * The ghost jumps from one snap point to the next; it never follows the pointer smoothly. A label by the pointer
 * says what the drop gives ("6 of 12 columns", "Golden 62 / 38") or why it isn't allowed. All positions are the
 * solver's own frame edges (model/grid.ts), in page pixels, drawn at the canvas scale.
 */
import type { LaneName, WidthFrame } from '@layout-synth/layout';

export interface CueMark {
  x: number;
  kind: 'column' | 'guide';
  /** For a resize: the span the snap gives, in twelfths of the lane. */
  twelfths?: number;
}

export interface CueRow {
  /** Content pixels (the first row's top is 0). */
  y: number;
  height: number;
  lane: LaneName;
}

export interface CueLabel {
  /** Container pixels. */
  left: number;
  top: number;
  text: string;
  blocked?: boolean;
  /** The one-time "Blocks snap to the page grid." line. */
  hint?: boolean;
}

export interface DragCuesProps {
  frame: WidthFrame;
  scale: number;
  /** The content point (page pixels) at the container's top left corner. */
  origin: { x: number; y: number };
  row?: CueRow;
  marks?: readonly CueMark[];
  snap?: CueMark;
  ghost?: { x0: number; x1: number; y: number; height: number };
  label?: CueLabel;
  settling?: boolean;
}

export const SNAP_HINT = 'Blocks snap to the page grid.';
/** How long the ghost takes to settle after a drop (canvas.css `cue-settle`). */
export const SETTLE_MS = 220;
const REACH = 10;

function RowGrid({ frame, scale, origin, row, marks }: Required<Pick<DragCuesProps, 'frame' | 'scale' | 'origin' | 'row'>> & { marks: readonly CueMark[] }) {
  const { first, last } = frame.tier.lanes[row.lane];
  const top = (row.y - origin.y) * scale - REACH;
  const height = row.height * scale + 2 * REACH;
  const cols = [];
  for (let c = first; c <= last; c++) {
    const x = frame.left[c] ?? 0;
    cols.push({ x, w: (frame.right[c] ?? x) - x });
  }
  return (
    <div className="cue-row" data-testid="snap-cues" data-lane={row.lane} data-columns={frame.tier.columns} style={{ top, height }}>
      {cols.map((c) => <i key={c.x} className="cue-col" data-testid="cue-col" data-x={c.x} data-w={c.w} style={{ left: (c.x - origin.x) * scale, width: c.w * scale }} />)}
      {marks.map((m) => <i key={`${m.kind}:${m.x}`} className={`cue-mark ${m.kind}`} data-testid="cue-mark" data-x={m.x} data-kind={m.kind} style={{ left: (m.x - origin.x) * scale }} />)}
    </div>
  );
}

export function DragCues(props: DragCuesProps) {
  const { frame, scale, origin, row, snap, ghost, label } = props;
  return (
    <div className={props.settling ? 'drag-cues settling' : 'drag-cues'} aria-hidden="true">
      {row && <RowGrid frame={frame} scale={scale} origin={origin} row={row} marks={props.marks ?? []} />}
      {ghost && (
        <div
          className="snap-ghost" data-testid="snap-ghost" data-x0={ghost.x0} data-x1={ghost.x1}
          style={{ left: (ghost.x0 - origin.x) * scale, top: (ghost.y - origin.y) * scale, width: (ghost.x1 - ghost.x0) * scale, height: ghost.height * scale }}
        />
      )}
      {snap && row && (
        <i
          className={`snap-line ${snap.kind}`} data-testid="snap-line" data-x={snap.x} data-kind={snap.kind} data-twelfths={snap.twelfths}
          style={{ left: (snap.x - origin.x) * scale, top: (row.y - origin.y) * scale - 2 * REACH, height: row.height * scale + 4 * REACH }}
        />
      )}
      {label && !props.settling && (
        <div className={label.blocked ? 'snap-label blocked' : 'snap-label'} data-testid="snap-label" data-blocked={label.blocked ? 'true' : 'false'} style={{ left: label.left + 14, top: label.top + 18 }}>
          <span>{label.text}</span>
          {label.hint && <span className="snap-hint" data-testid="snap-hint">{SNAP_HINT}</span>}
        </div>
      )}
    </div>
  );
}

const HINT_KEY = 'layout-editor:snap-hint-seen';

/** Whether the one-time snapping hint should still show (the first drag ever, in this browser). */
export function snapHintDue(): boolean {
  try {
    return window.localStorage.getItem(HINT_KEY) === null;
  } catch {
    return false;
  }
}

export function snapHintSeen(): void {
  try {
    window.localStorage.setItem(HINT_KEY, '1');
  } catch {
    // Without storage the hint shows again next visit; nothing else depends on it.
  }
}
