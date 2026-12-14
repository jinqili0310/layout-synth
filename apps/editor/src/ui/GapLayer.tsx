/**
 * The page's gaps as small blocks (docs/editor/spacing.md). At rest nothing is drawn: each gap only has a
 * transparent hit zone, clipped so it never covers a block. Resting the pointer on a gap (120 ms) fades in a quiet
 * outline on that one gap, as a block's hover does; passing over the page lights nothing. Selecting (click) or
 * dragging a gap lights every other gap of the same role (they move together), with a label giving its size, its
 * step on the spacing scale and how it relates to the other roles.
 * While a gap is dragged its role is drawn at the step under the pointer (or the reason the step is refused), and
 * the solved page at that step is drawn faintly once the pointer rests. While a block moves, every gap is drawn
 * faintly, with no hit zones.
 */
import type { Heuristic } from '@layout-synth/layout';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { PAGE_PADDING } from '../export/types';
import { columnGutters, hitRect, pageGaps, resized, type GapRect } from '../model/gaps';
import type { Placement } from '../model/geometry';
import { relationLabel, tierOf } from '../model/spacing';
import { screenRect } from './SelectionChrome';
import type { GapDrag } from './useGapDrag';
import type { PreviewBoxes } from './useMovePreview';

export interface GapLayerProps {
  placement: Placement;
  scale: number;
  heuristic: Heuristic;
  selected: GapRect | undefined;
  /** A block is being moved: every gap is drawn faintly and none can be grabbed. */
  moving: boolean;
  drag: GapDrag;
  preview: PreviewBoxes | undefined;
  range: { top: number; bottom: number } | undefined;
}

/** How long the pointer rests on a gap before its outline shows, so a pointer passing over the page lights nothing. */
export const HOVER_INTENT_MS = 120;

/** The gap under the pointer once it has rested there `HOVER_INTENT_MS`; `shown` is the last one, kept for the fade out. */
function useGapHover(): { hovered: GapRect | undefined; shown: GapRect | undefined; enter: (g: GapRect) => void; leave: (g: GapRect) => void } {
  const [hovered, setHovered] = useState<GapRect | undefined>();
  const [shown, setShown] = useState<GapRect | undefined>();
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const enter = (g: GapRect) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setHovered(g);
      setShown(g);
    }, HOVER_INTENT_MS);
  };
  const leave = (g: GapRect) => {
    window.clearTimeout(timer.current);
    setHovered((h) => (h?.key === g.key ? undefined : h));
  };
  return { hovered, shown, enter, leave };
}

/** The gap at the role's new value; a margin is the space to the content, which the page's maximum width can widen. */
function sized(gap: GapRect, value: number, p: Placement): GapRect {
  if (gap.role !== 'margin') return resized(gap, value);
  const content = Math.min(p.w - 2 * value, p.frame.preset.maxContentWidth);
  return resized(gap, Math.floor((p.w - content) / 2));
}

function inRange(gap: GapRect, range: GapLayerProps['range']): boolean {
  return !range || (gap.y + gap.height >= range.top && gap.y <= range.bottom);
}

function Label({ text, at, blocked, testId }: { text: string; at: { left: number; top: number }; blocked?: boolean; testId: string }) {
  return (
    <div className={blocked ? 'gap-label blocked' : 'gap-label'} data-testid={testId} data-verdict={blocked ? 'blocked' : 'ok'} style={{ left: at.left + 12, top: at.top + 14 }}>
      {text}
    </div>
  );
}

function Chip({ gap, scale, cls, value }: { gap: GapRect; scale: number; cls: string; value?: number }) {
  return (
    <i
      className={`gap-chip ${gap.role} ${cls}`} data-testid="gap-chip" data-role={gap.role} data-key={gap.key}
      data-value={value ?? (gap.axis === 'x' ? gap.width : gap.height)} style={screenRect(gap, scale, PAGE_PADDING)}
    />
  );
}

export function GapLayer(props: GapLayerProps) {
  const { placement: p, scale, heuristic, drag, range } = props;
  const hover = useGapHover();
  const gaps = pageGaps(p).filter((g) => inRange(g, range));
  const view = drag.view ?? drag.after?.view;
  const selected = props.selected && gaps.find((g) => g.key === props.selected?.key);
  const focus = view?.gap ?? (props.moving ? undefined : selected);
  const hovered = !props.moving && !view && hover.hovered && gaps.some((g) => g.key === hover.hovered?.key);
  const outline = hover.shown && (gaps.find((g) => g.key === hover.shown?.key) ?? hover.shown);
  const role = focus?.role;
  const lit = role ? gaps.filter((g) => g.role === role) : [];
  const allowed = view && view.option.reason === undefined ? view.option.value : undefined;
  const settling = drag.view === undefined && drag.after !== undefined;
  const steps = view?.steps;
  const tier = steps ? tierOf(heuristic, steps, p.w) : p.frame.tier;
  const label = (gap: GapRect): { left: number; top: number } => {
    const r = screenRect(gap, scale, PAGE_PADDING);
    return { left: r.left + r.width / 2, top: r.top + r.height / 2 };
  };

  return (
    <div className={settling ? 'gap-layer settling' : 'gap-layer'} data-testid="gap-layer" data-role={role ?? ''}>
      {props.moving && gaps.map((g) => <Chip key={g.key} gap={g} scale={scale} cls="faint" />)}
      {role === 'gutter' && columnGutters(p).map((g) => <Chip key={g.key} gap={g} scale={scale} cls="column" />)}
      {lit.map((g) => {
        const shown = allowed !== undefined ? sized(g, allowed, p) : g;
        return <Chip key={g.key} gap={shown} scale={scale} cls={[g.key === focus?.key ? 'focus' : 'related', allowed !== undefined ? 'ghost' : ''].join(' ')} value={allowed} />;
      })}
      {props.preview && drag.view && (
        <div className="move-preview" data-testid="gap-preview" data-ms={props.preview.ms}>
          {props.preview.boxes.map((b) => <i key={b.id} className="preview-box" data-testid="preview-box" data-id={b.id} data-x={b.x} data-y={b.y} data-w={b.width} data-h={b.height} style={screenRect(b, scale, PAGE_PADDING)} />)}
        </div>
      )}
      {drag.view && <Label testId="gap-label" text={drag.view.option.reason ?? (tier ? relationLabel(heuristic, tier, drag.view.gap.role) : '')} blocked={drag.view.option.reason !== undefined} at={drag.view.pointer} />}
      {!drag.view && !settling && focus && tier && <Label testId="gap-label" text={relationLabel(heuristic, tier, focus.role)} at={label(focus)} />}
      {outline && <i className="gap-hover" data-testid="gap-hover" data-shown={hovered ? '1' : '0'} data-key={outline.key} style={screenRect(outline, scale, PAGE_PADDING)} />}
      {!props.moving && gaps.map((g) => (
        <div
          key={g.key} className={g.key === selected?.key ? 'gap-hit selected' : 'gap-hit'} data-testid="gap-hit" data-role={g.role} data-key={g.key}
          title={`${relationLabel(heuristic, p.frame.tier, g.role)}. Drag to change; click to select.`}
          style={screenRect(hitRect(g, p.boxes, scale), scale, PAGE_PADDING)}
          onPointerEnter={() => hover.enter(g)} onPointerLeave={() => hover.leave(g)}
          onPointerDown={(e: PointerEvent<HTMLDivElement>) => drag.start(e, g)}
        />
      ))}
    </div>
  );
}
