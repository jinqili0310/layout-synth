/**
 * Resize handles on the selected block: its right edge and the two dots at its bottom corners. Dragging shows
 * the width asked for (in twelfths of the page); letting go sets the block's span hint (SPEC 2.6), and the
 * solver decides the actual width.
 */
import { useRef, useState, type PointerEvent } from 'react';

export interface ResizeHandlesProps {
  /** The box's width on screen. */
  width: number;
  /** Screen pixels per twelfth of the content width. */
  twelfth: number;
  onResize(span: number): void;
}

type Side = 'left' | 'right';

interface Drag {
  side: Side;
  x: number;
  start: number;
  span: number;
}

function spanOf(drag: Drag, clientX: number, width: number, twelfth: number): number {
  const dx = drag.side === 'right' ? clientX - drag.x : drag.x - clientX;
  return Math.min(12, Math.max(1, Math.round((width + dx) / Math.max(1, twelfth))));
}

export function ResizeHandles({ width, twelfth, onResize }: ResizeHandlesProps) {
  const drag = useRef<Drag | undefined>(undefined);
  const [ghost, setGhost] = useState<{ side: Side; span: number } | undefined>();
  const down = (side: Side) => (e: PointerEvent<HTMLElement>): void => {
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const start = spanOf({ side, x: e.clientX, start: 0, span: 0 }, e.clientX, width, twelfth);
    drag.current = { side, x: e.clientX, start, span: start };
    setGhost({ side, span: drag.current.span });
  };
  const move = (e: PointerEvent<HTMLElement>): void => {
    const d = drag.current;
    if (!d) return;
    d.span = spanOf(d, e.clientX, width, twelfth);
    setGhost({ side: d.side, span: d.span });
  };
  const up = (): void => {
    const d = drag.current;
    drag.current = undefined;
    setGhost(undefined);
    if (d && d.span !== d.start) onResize(d.span);
  };
  const handle = (side: Side, cls: string, testId: string, label: string) => (
    <span
      className={cls} data-testid={testId} role="separator" aria-orientation="vertical" aria-label={label} title={label}
      onMouseDown={(e) => e.stopPropagation()} onPointerDown={down(side)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
    />
  );
  const ghostWidth = ghost ? ghost.span * twelfth : 0;
  return (
    <>
      {handle('right', 'resize-edge', 'resize-right', 'Drag to resize')}
      {handle('left', 'resize-dot resize-dot-left', 'resize-left', 'Drag to resize')}
      {handle('right', 'resize-dot resize-dot-right', 'resize-corner', 'Drag to resize')}
      {ghost && (
        <div className="resize-ghost" data-testid="resize-ghost" style={ghost.side === 'right' ? { left: 0, width: ghostWidth } : { right: 0, width: ghostWidth }}>
          <span>{`${ghost.span} of 12`}</span>
        </div>
      )}
    </>
  );
}
