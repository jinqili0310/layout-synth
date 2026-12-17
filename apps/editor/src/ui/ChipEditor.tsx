/**
 * Typing a button's label on the page (docs/editor/buttons.md): an input over the button, in its place and font size.
 * Enter or Escape stops editing; the label's link is set in the Block tab.
 */
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { laidOutIndices, setLabel, type LinkBlock } from '../model/buttonLinks';
import type { PlacedBox } from '../model/geometry';

export interface ChipEditorProps {
  block: LinkBlock;
  box: PlacedBox;
  /** The button's index among the laid-out labels, as the canvas numbers them (data-chip). */
  chip: number;
  onChange(block: LinkBlock): void;
  onDone(): void;
}

type Rect = { left: number; top: number; width: number; height: number };

/** Where the button is drawn, in the page's coordinates: its mark inside the block's box. */
function chipRect(box: PlacedBox, chip: number): Rect | undefined {
  const el = document.querySelector<HTMLElement>(`.lp-composite[data-block="${CSS.escape(box.id)}"] [data-chip="${chip}"]`);
  return el ? { left: box.x + el.offsetLeft, top: box.y + el.offsetTop, width: el.offsetWidth, height: el.offsetHeight } : undefined;
}

export function ChipEditor({ block, box, chip, onChange, onDone }: ChipEditorProps) {
  const ref = useRef<HTMLInputElement>(null);
  const [index] = useState(() => laidOutIndices(block)[chip] ?? 0);
  const [rect, setRect] = useState<Rect | undefined>();
  useLayoutEffect(() => {
    const next = chipRect(box, chip);
    if (next) setRect((r) => (r && r.left === next.left && r.top === next.top && r.width === next.width && r.height === next.height ? r : next));
  }, [box, chip, block]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && document.activeElement !== el) {
      el.focus({ preventScroll: true });
      el.select();
    }
  }, [rect]);
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>): void => {
    e.stopPropagation();
    if (e.key === 'Escape' || e.key === 'Enter') {
      e.preventDefault();
      onDone();
    }
  };
  if (!rect) return null;
  const fontSize = box.fontSize ?? 16;
  return (
    <input
      ref={ref}
      className="lp-editor lp-chip-editor"
      data-testid="chip-editor"
      aria-label={`Button ${index + 1} label`}
      spellCheck={false}
      value={block.labels[index] ?? ''}
      style={{ left: rect.left, top: rect.top, width: Math.max(rect.width, 4 * fontSize), height: rect.height, fontSize: `${fontSize}px` }}
      onChange={(e) => onChange(setLabel(block, index, e.target.value))}
      onKeyDown={onKeyDown}
      onBlur={onDone}
      onMouseDown={(e) => e.stopPropagation()}
    />
  );
}
