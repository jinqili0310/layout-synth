/**
 * Follows the canvas scroll for the section bar (R23): the section at the reading line, and whether the
 * selection is still on screen. State changes only when either answer changes, so scrolling re-renders the
 * editor only at a section boundary.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { PAGE_PADDING } from '../export/types';
import { onScreen, readingSection, type PageMapping, type ScrollView } from '../model/readingSection';
import type { SectionSpan } from '../model/sections';
import { GUTTER } from './Canvas';

export interface BarSectionInput {
  spans: readonly SectionSpan[];
  boxes: readonly { id: string; y: number; height: number }[];
  scale: number;
  selectedId: string | undefined;
  selectedSection: string | undefined;
}

interface Reading {
  /** The section at the reading line; undefined before the canvas has reported its view. */
  scrolled: string | undefined;
  /** Whether the selected block or section is on screen (true when nothing can be judged). */
  selectionShown: boolean;
}

export interface BarSection extends Reading {
  onView(view: ScrollView): void;
}

function selectionShown(input: BarSectionInput, view: ScrollView, map: PageMapping): boolean {
  if (input.selectedSection !== undefined) {
    const span = input.spans.find((s) => s.key === input.selectedSection);
    return !span || onScreen(span.top, span.top + span.height, view, map);
  }
  if (input.selectedId === undefined) return false;
  const box = input.boxes.find((b) => b.id === input.selectedId);
  return !box || onScreen(box.y, box.y + box.height, view, map);
}

export function useBarSection(input: BarSectionInput): BarSection {
  const latest = useRef(input);
  latest.current = input;
  const view = useRef<ScrollView | undefined>(undefined);
  const [state, setState] = useState<Reading>({ scrolled: undefined, selectionShown: true });
  const update = useCallback(() => {
    const v = view.current;
    if (!v) return;
    const now = latest.current;
    const map = { scale: now.scale, offset: GUTTER + PAGE_PADDING * now.scale };
    setState((prev) => {
      const next = { scrolled: readingSection(now.spans, v, map, prev.scrolled), selectionShown: selectionShown(now, v, map) };
      return next.scrolled === prev.scrolled && next.selectionShown === prev.selectionShown ? prev : next;
    });
  }, []);
  const onView = useCallback((v: ScrollView) => {
    view.current = v;
    update();
  }, [update]);
  useEffect(update, [input.spans, input.boxes, input.scale, input.selectedId, input.selectedSection, update]);
  return { ...state, onView };
}
