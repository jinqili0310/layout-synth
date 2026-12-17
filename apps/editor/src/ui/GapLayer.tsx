/**
 * The page's gaps as small blocks (docs/editor/spacing.md). At rest nothing is drawn: each gap only has a
 * transparent hit zone, clipped so it never covers a block nor the selected block's chrome. Resting the pointer on a
 * gap (120 ms) fades in a hatched outline on that one gap, with one small handle at its middle and its size beside
 * it, as Figma draws auto-layout spacing; passing over the page lights nothing. Only the handle has a resize cursor
 * and only the handle drags; a click anywhere on the gap selects it. Selecting or dragging a gap lights every other
 * gap of the same role (they move together), with a label giving its size, its step on the spacing scale and how it
 * relates to the other roles.
 * While a gap is dragged its role is drawn at the step under the pointer (or the reason the step is refused), and
 * the solved page at that step is drawn faintly once the pointer rests. While a block moves, every gap is drawn
 * faintly, with no hit zones.
 */
import type { Heuristic } from '@layout-synth/layout';
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { PAGE_PADDING } from '../export/types';
import { chromeArea, columnGutters, handleRect, hitRect, outside, pageGaps, resized, type Area, type GapRect } from '../model/gaps';
import type { Placement } from '../model/geometry';
import { relationLabel, tierOf } from '../model/spacing';
import { screenRect } from './SelectionChrome';
import type { GapDrag } from './useGapDrag';
import type { PreviewBoxes } from './liveWatch';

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
  /** The part of the page on screen, without overscan: a tall strip's handle is centred within it. */
  view?: { top: number; bottom: number };
  /** The selected block, whose chrome no gap reaches under. */
  chromeOf: string | undefined;
  /** More page areas no gap reaches into (the selected section, page pixels). */
  keepOut?: readonly Area[];
  onSelect(gap: GapRect): void;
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

const size = (gap: GapRect): number => Math.round(gap.axis === 'x' ? gap.width : gap.height);

function Chip({ gap, scale, cls, value, pill }: { gap: GapRect; scale: number; cls: string; value?: number; pill?: boolean }) {
  const r = screenRect(gap, scale, PAGE_PADDING);
  const h = pill ? screenRect(handleRect(gap, gap.axis, scale), scale, PAGE_PADDING) : undefined;
  return (
    <i className={`gap-chip ${gap.role} ${cls}`} data-testid="gap-chip" data-role={gap.role} data-key={gap.key} data-value={value ?? size(gap)} style={r}>
      {h && <b className={`gap-pill ${gap.axis}`} style={{ left: h.left - r.left, top: h.top - r.top, width: h.width, height: h.height }} />}
    </i>
  );
}

/** The size next to a handle (`h`, screen pixels): to its right on a row gap, under it on a strip down the page. */
function Badge({ h, axis, value, shown }: { h: { left: number; top: number; width: number; height: number }; axis: GapRect['axis']; value: number; shown: boolean }) {
  const at = axis === 'y' ? { left: h.left + h.width + 4, top: h.top + h.height / 2 - 9 } : { left: h.left + h.width / 2 - 14, top: h.top + h.height + 4 };
  return <span className="gap-badge" data-testid="gap-badge" data-shown={shown ? '1' : '0'} style={at}>{value}</span>;
}

/** A press on a gap's body selects it on release and starts no drag; like the canvas, it lets go of a field. */
function press(e: PointerEvent<HTMLDivElement>): void {
  if (e.button !== 0) return;
  e.preventDefault();
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

/** The hit zone of one gap; it holds the gap's handle when the gap is hovered or selected. */
function Hit(props: { gap: GapRect; layer: GapLayerProps; hover: ReturnType<typeof useGapHover>; handle: boolean; obstacles: readonly Area[] }) {
  const { gap: g, layer, hover } = props;
  const { placement: p, scale, heuristic } = layer;
  const hit = hitRect(g, props.obstacles, scale);
  const r = screenRect(hit, scale, PAGE_PADDING);
  const h = screenRect(handleRect(hit, g.axis, scale, layer.view), scale, PAGE_PADDING);
  return (
    <div
      className={g.key === layer.selected?.key ? 'gap-hit selected' : 'gap-hit'} data-testid="gap-hit" data-role={g.role} data-key={g.key}
      title={`${relationLabel(heuristic, p.frame.tier, g.role)}. Click to select; drag the handle to change.`} style={r}
      onPointerEnter={() => hover.enter(g)} onPointerLeave={() => hover.leave(g)}
      onPointerDown={press} onClick={() => layer.onSelect(g)}
    >
      {props.handle && (
        <span
          className={`gap-handle ${g.axis}`} data-testid="gap-handle" data-key={g.key} role="separator" aria-orientation={g.axis === 'x' ? 'vertical' : 'horizontal'}
          aria-label="Drag to change this gap" title="Drag to change; Alt+↑ / Alt+↓ when selected" style={{ left: h.left - r.left, top: h.top - r.top, width: h.width, height: h.height }}
          onPointerDown={(e: PointerEvent<HTMLSpanElement>) => layer.drag.start(e, g)} onClick={(e) => e.stopPropagation()}
        />
      )}
    </div>
  );
}

export function GapLayer(props: GapLayerProps) {
  const { placement: p, scale, heuristic, drag, range } = props;
  const hover = useGapHover();
  const chrome = p.boxes.find((b) => b.id === props.chromeOf);
  const keepOut = [...(chrome ? chromeArea(chrome, scale) : []), ...(props.keepOut ?? [])];
  const obstacles = [...p.boxes, ...keepOut];
  // Every gap of the page, once per placement: a drag re-renders this layer on each pointer move and frame.
  const all = useMemo(() => pageGaps(p), [p]);
  const gaps = all.filter((g) => inRange(g, range)).flatMap((g) => outside(g, keepOut));
  const view = drag.view ?? drag.after?.view;
  const selected = props.selected && gaps.find((g) => g.key === props.selected?.key);
  const focus = view?.gap ?? (props.moving ? undefined : selected);
  const hovered = !props.moving && !view && hover.hovered && gaps.some((g) => g.key === hover.hovered?.key);
  const outline = hover.shown && gaps.find((g) => g.key === hover.shown?.key);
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
  const handleOf = (g: GapRect) => !drag.view && ((hovered && g.key === hover.hovered?.key) || g.key === selected?.key);
  const ghost = drag.view && lit.find((g) => g.key === focus?.key);
  const ghostShown = ghost && (allowed !== undefined ? sized(ghost, allowed, p) : ghost);
  const badgeAt = (g: GapRect) => screenRect(handleRect(hitRect(g, obstacles, scale), g.axis, scale, props.view), scale, PAGE_PADDING);

  return (
    <div className={settling ? 'gap-layer settling' : 'gap-layer'} data-testid="gap-layer" data-role={role ?? ''}>
      {props.moving && gaps.map((g) => <Chip key={g.key} gap={g} scale={scale} cls="faint" />)}
      {role === 'gutter' && columnGutters(p).flatMap((g) => outside(g, keepOut)).map((g) => <Chip key={g.key} gap={g} scale={scale} cls="column" />)}
      {lit.map((g) => {
        const shown = allowed !== undefined ? sized(g, allowed, p) : g;
        const on = g.key === focus?.key;
        return <Chip key={g.key} gap={shown} scale={scale} cls={[on ? 'focus' : 'related', allowed !== undefined ? 'ghost' : ''].join(' ')} value={allowed} pill={on && drag.view !== undefined} />;
      })}
      {props.preview && drag.view && (
        <div className="move-preview" data-testid="gap-preview" data-ms={props.preview.ms}>
          {props.preview.boxes.map((b) => <i key={b.id} className="preview-box" data-testid="preview-box" data-id={b.id} data-x={b.x} data-y={b.y} data-w={b.width} data-h={b.height} style={screenRect(b, scale, PAGE_PADDING)} />)}
        </div>
      )}
      {drag.view && <Label testId="gap-label" text={drag.view.option.reason ?? (tier ? relationLabel(heuristic, tier, drag.view.gap.role) : '')} blocked={drag.view.option.reason !== undefined} at={drag.view.pointer} />}
      {!drag.view && !settling && focus && tier && <Label testId="gap-label" text={relationLabel(heuristic, tier, focus.role)} at={label(focus)} />}
      {outline && <i className="gap-hover" data-testid="gap-hover" data-shown={hovered ? '1' : '0'} data-key={outline.key} style={screenRect(outline, scale, PAGE_PADDING)} />}
      {outline && !drag.view && <Badge h={badgeAt(outline)} axis={outline.axis} value={size(outline)} shown={Boolean(hovered)} />}
      {ghostShown && <Badge h={screenRect(handleRect(ghostShown, ghostShown.axis, scale), scale, PAGE_PADDING)} axis={ghostShown.axis} value={size(ghostShown)} shown />}
      {!props.moving && gaps.map((g) => <Hit key={g.key} gap={g} layer={props} hover={hover} handle={Boolean(handleOf(g))} obstacles={obstacles} />)}
    </div>
  );
}
