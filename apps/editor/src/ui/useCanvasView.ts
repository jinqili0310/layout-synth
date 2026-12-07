/** What the canvas shows: the placement at the chosen width, its scale on screen, and the ruler's breakpoints. */
import type { Block } from '@layout-synth/layout';
import { useCallback, useMemo, useState } from 'react';
import { breakpointsOf, type Breakpoints } from '../model/breakpoints';
import { placeLayout, type PlacedBox, type Placement } from '../model/geometry';
import { MAX_WIDTH, MIN_WIDTH } from '../model/limits';
import { GUTTER } from './Canvas';
import type { LiveLayout } from './useLayout';
import type { View } from './useView';

export interface CanvasView {
  placement: Placement | undefined;
  blocks: ReadonlyMap<string, Block>;
  byId: ReadonlyMap<string, PlacedBox>;
  scale: number;
  points: Breakpoints | undefined;
  onPanelWidth(width: number): void;
}

export function useCanvasView(view: View, live: LiveLayout): CanvasView {
  const [panel, setPanel] = useState(0);
  const solved = live.state.page;
  const layout = live.state.layout;
  const blocks = useMemo(() => new Map<string, Block>((solved?.blocks ?? []).map((b) => [b.id, b])), [solved]);
  const placement = useMemo(() => (layout && solved ? placeLayout(layout, blocks, solved.heuristic, view.width) : undefined), [layout, solved, blocks, view.width]);
  const byId = useMemo(() => new Map((placement?.boxes ?? []).map((b) => [b.id, b])), [placement]);
  const points = useMemo(() => (layout ? breakpointsOf(layout) : undefined), [layout]);
  const { setPanelWidth } = view;
  const onPanelWidth = useCallback((width: number) => {
    setPanel(width);
    setPanelWidth(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.floor(width - 2 * GUTTER))));
  }, [setPanelWidth]);
  const available = Math.max(1, panel - 2 * GUTTER);
  const fitScale = panel > 0 && view.width > available ? available / view.width : 1;
  return { placement, blocks, byId, scale: fitScale * view.zoom, points, onPanelWidth };
}
