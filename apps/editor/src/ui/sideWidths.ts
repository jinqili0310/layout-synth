/**
 * The side panels' widths (R55, docs/editor/sidebars.md): the left sidebar and the right panel each have a drag
 * handle on their inner edge. A width is clamped to its panel's range and, past its default, to what leaves the
 * canvas `CANVAS_MIN` wide, re-clamped when the window resizes, and saved per browser as an editor preference,
 * apart from the site and its pages, so it never touches a page's stored bytes or the undo history. Without a saved
 * width the default applies.
 */
import { useCallback, useEffect, useState, type CSSProperties } from 'react';

export const SIDEBAR_WIDTHS_KEY = 'layout-editor:sidebar-widths';
export type Side = 'left' | 'right';

export interface SideRange {
  min: number;
  initial: number;
  max: number;
}

export const SIDE_RANGES: Readonly<Record<Side, SideRange>> = {
  left: { min: 200, initial: 240, max: 400 },
  right: { min: 272, initial: 288, max: 480 },
};
/** The canvas keeps at least this width beside the panels. */
export const CANVAS_MIN = 480;
/** An arrow key's step, and a Page key's. */
export const SIDE_STEP = 16;
export const SIDE_PAGE = 64;

type Stored = Partial<Record<Side, number>>;

function readStored(): Stored {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(SIDEBAR_WIDTHS_KEY) ?? '{}');
    const out: Stored = {};
    if (raw && typeof raw === 'object') {
      for (const side of ['left', 'right'] as const) {
        const value = (raw as Record<string, unknown>)[side];
        if (typeof value === 'number' && Number.isFinite(value)) out[side] = value;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeStored(stored: Stored): void {
  try {
    if (stored.left === undefined && stored.right === undefined) localStorage.removeItem(SIDEBAR_WIDTHS_KEY);
    else localStorage.setItem(SIDEBAR_WIDTHS_KEY, JSON.stringify(stored));
  } catch {
    // Storage full or blocked: the width still holds for this visit.
  }
}

/**
 * The range a side may take in a window this wide, with the other panel at `other` px (0 when hidden). Widening stops
 * where the canvas would drop under `CANVAS_MIN`, but never below the default, so a narrow window keeps its layout.
 */
export function sideBounds(side: Side, windowWidth: number, other: number): { min: number; max: number } {
  const { min, initial, max } = SIDE_RANGES[side];
  return { min, max: Math.max(initial, Math.min(max, windowWidth - CANVAS_MIN - other)) };
}

const clamp = (value: number, b: { min: number; max: number }) => Math.round(Math.min(b.max, Math.max(b.min, value)));

export interface SideWidths {
  /** Each side's width as drawn. */
  width: Readonly<Record<Side, number>>;
  bounds(side: Side): { min: number; max: number };
  /** Shows a width while dragging; `save` keeps it for this browser. */
  set(side: Side, value: number, save: boolean): void;
  reset(side: Side): void;
  /** The grid's column widths, as custom properties for `.app`. */
  style: CSSProperties;
}

function useWindowWidth(): number {
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const on = () => setWidth(window.innerWidth);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return width;
}

/** `shown`: which panels are open; a hidden one leaves its room to the other. */
export function useSideWidths(shown: Readonly<Record<Side, boolean>>): SideWidths {
  const [stored, setStored] = useState(readStored);
  const windowWidth = useWindowWidth();
  const raw = (side: Side) => stored[side] ?? SIDE_RANGES[side].initial;
  const bounds = (side: Side) => {
    const other: Side = side === 'left' ? 'right' : 'left';
    return sideBounds(side, windowWidth, shown[other] ? clamp(raw(other), SIDE_RANGES[other]) : 0);
  };
  const width = { left: clamp(raw('left'), bounds('left')), right: clamp(raw('right'), bounds('right')) };
  const set = useCallback((side: Side, value: number | undefined, save: boolean) => {
    setStored((prev) => {
      const next = { ...prev, [side]: value };
      if (value === undefined) delete next[side];
      if (save) writeStored(next);
      return next;
    });
  }, []);
  const style = { '--left-w': `${width.left}px`, '--right-w': `${width.right}px` } as CSSProperties;
  return {
    width, bounds, style,
    set: (side, value, save) => set(side, clamp(value, bounds(side)), save),
    reset: (side) => set(side, undefined, true),
  };
}
