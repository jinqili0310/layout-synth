/**
 * The drag handle on a side panel's inner edge (R55, sideWidths.ts): drag it, or focus it and use the arrow keys
 * (16 px; the edge moves the way the arrow points), Page Up and Page Down (64 px), Home and End (the narrowest and the
 * widest); a double-click or Enter puts the panel back to its default width.
 */
import type { KeyboardEvent, PointerEvent } from 'react';
import { SIDE_PAGE, SIDE_STEP, type Side, type SideWidths } from './sideWidths';

const NAMES: Readonly<Record<Side, string>> = { left: 'Left sidebar width', right: 'Right panel width' };

/** The width a key asks for, null to reset, undefined for a key that is not ours. */
function keyWidth(key: string, side: Side, now: number, b: { min: number; max: number }): number | null | undefined {
  const toRight = side === 'left' ? 1 : -1;
  const moves: Readonly<Record<string, number | null>> = {
    ArrowRight: now + toRight * SIDE_STEP, ArrowLeft: now - toRight * SIDE_STEP,
    PageUp: now + SIDE_PAGE, PageDown: now - SIDE_PAGE,
    Home: b.min, End: b.max, Enter: null,
  };
  return key in moves ? moves[key] : undefined;
}

function startDrag(event: PointerEvent<HTMLElement>, side: Side, widths: SideWidths): void {
  event.preventDefault();
  const target = event.currentTarget;
  target.setPointerCapture(event.pointerId);
  const from = widths.width[side];
  const at = (e: globalThis.PointerEvent) => from + (side === 'left' ? 1 : -1) * (e.clientX - event.clientX);
  const move = (e: globalThis.PointerEvent) => widths.set(side, at(e), false);
  const up = (e: globalThis.PointerEvent) => {
    widths.set(side, at(e), true);
    target.removeEventListener('pointermove', move);
    target.removeEventListener('pointerup', up);
    target.removeEventListener('pointercancel', up);
  };
  target.addEventListener('pointermove', move);
  target.addEventListener('pointerup', up);
  target.addEventListener('pointercancel', up);
}

export function SideResizer({ side, widths }: { side: Side; widths: SideWidths }) {
  const b = widths.bounds(side);
  const now = widths.width[side];
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const value = keyWidth(event.key, side, now, b);
    if (value === undefined) return;
    event.preventDefault();
    if (value === null) widths.reset(side);
    else widths.set(side, value, true);
  };
  return (
    <div
      className={`side-resizer ${side}`} data-testid={`resize-${side}`} role="separator" aria-orientation="vertical" tabIndex={0}
      aria-label={NAMES[side]} aria-controls={side === 'left' ? 'sidebar' : 'rightpanel'} title="Drag to resize; double-click to reset"
      aria-valuemin={b.min} aria-valuemax={b.max} aria-valuenow={now}
      onPointerDown={(e) => { if (e.button === 0) startDrag(e, side, widths); }} onKeyDown={onKeyDown} onDoubleClick={() => widths.reset(side)}
    />
  );
}
