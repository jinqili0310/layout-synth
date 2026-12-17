/**
 * The live drag preview in the editor (docs/editor/grid.md, "Live drag"): one LiveDrag (liveDrag.ts) with its own
 * solver worker serves every drag on the canvas: moving, resizing, adding from the Add tab and dragging a gap.
 * While a drag goes on, `view` is the solved page the drop would give, laid out at the canvas width with its
 * section bands, and the canvas draws it instead of the page. The frames are shown through the shared preview
 * layer (previewLayer.ts, also used by "Try another layout"), one per animation frame. After the drop the frame
 * stays until the editor's own layout shows the same page. Pages above LARGE_PAGE_BLOCKS blocks are solved at most
 * every LARGE_PAGE_MS.
 * With `?live-verify` in the URL every shown frame is also checked by the verifier, for the e2e; the counts go on
 * the canvas's live-frame element.
 */
import type { Block, LayoutPage } from '@layout-synth/layout';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PAGE_PADDING } from '../export/types';
import type { EditorDoc, SectionTone } from '../model/doc';
import { placeLayout, type PlacedBox, type Placement } from '../model/geometry';
import type { Gesture } from '../model/liveDrag';
import type { Placeholder } from '../model/page';
import { blockTones, sectionBands, sectionKeys, type Band } from '../model/sections';
import type { Report } from '@layout-synth/layout-verify';
import { LayoutSession, workerChannel, type SessionState } from '../worker/session';
import { usePreviewLayer, type PreviewFrame } from './previewLayer';
import { LiveDrag, samePage, type LiveClock, type LiveFrame, type LiveStats } from './liveDrag';
import type { LiveLayout } from './useLayout';

/** The editor's large-page threshold (the hints' own): above it the live frames are throttled. */
export const LARGE_PAGE_BLOCKS = 400;
export const LARGE_PAGE_MS = 120;
/** A drop the editor never takes (a full page, say) does not leave its frame on screen. */
const HOLD_MS = 1500;

export interface LiveView extends PreviewFrame {
  page: LayoutPage;
  byId: ReadonlyMap<string, PlacedBox>;
  placeholders: ReadonlyMap<string, Placeholder>;
  bands: readonly Band[];
  tones: ReadonlyMap<string, SectionTone>;
  /** The block the gesture moves, adds or resizes. */
  subject: string | undefined;
  ms: number;
  /** The main-thread ms building this view took. */
  build: number;
  /** When the editor began drawing the frame, to time the main-thread work it costs. */
  since: number;
}

export interface LiveDragApi {
  view: LiveView | undefined;
  /** The page was dragged on, and the drag is over (held until the editor has the same page). */
  active: boolean;
  begin(): void;
  want(gesture: Gesture | undefined): void;
  /** The drop: the gesture to commit, the one shown; undefined when there is nothing to commit. */
  finish(): Gesture | undefined;
  cancel(): void;
  /** The canvas drew the frame: the main-thread time it took, from building the view to the commit. */
  drawn(ms: number): void;
}

export interface LiveRecord {
  stats: LiveStats;
  renders: number[];
  verified: number;
  violations: number;
}

declare global {
  interface Window {
    __liveDrag?: LiveRecord;
  }
}

const browserClock: LiveClock = {
  now: () => performance.now(),
  frame: (cb) => requestAnimationFrame(cb),
  cancel: (id) => cancelAnimationFrame(id),
};

function subjectOf(g: Gesture): string | undefined {
  return g.kind === 'add' ? g.block.id : g.kind === 'move' || g.kind === 'resize' || g.kind === 'slot' ? g.id : undefined;
}

function viewOf(frame: LiveFrame, width: number): Omit<LiveView, 'since'> {
  const start = performance.now();
  const blocks = new Map<string, Block>(frame.page.blocks.map((b) => [b.id, b]));
  const placement = placeLayout(frame.layout, blocks, frame.page, width);
  const keys = sectionKeys(frame.doc.blocks);
  const view = {
    key: frame.key, placement, blocks, page: frame.page, byId: new Map(placement.boxes.map((b) => [b.id, b])), placeholders: frame.placeholders,
    bands: sectionBands(placement.boxes, keys, frame.doc.tones, PAGE_PADDING), tones: blockTones(keys, frame.doc.tones),
    subject: subjectOf(frame.gesture), ms: Math.round(frame.ms),
  };
  return { ...view, build: performance.now() - start };
}

function useController(record: LiveRecord, onFrame: (frame: LiveFrame | undefined) => void) {
  const drag = useRef<LiveDrag | undefined>(undefined);
  const worker = useRef<Worker | undefined>(undefined);
  const deliver = useRef(onFrame);
  deliver.current = onFrame;
  useEffect(() => () => worker.current?.terminate(), []);
  return useCallback((): LiveDrag => {
    if (!drag.current) {
      const make = (onState: (state: SessionState) => void): LayoutSession => {
        worker.current = new Worker(new URL('../worker/solver.worker.ts', import.meta.url), { type: 'module' });
        return new LayoutSession(workerChannel(worker.current), onState);
      };
      drag.current = new LiveDrag(make, browserClock, (frame) => deliver.current(frame));
      record.stats = drag.current.stats;
      if (new URLSearchParams(window.location.search).has('live-verify')) drag.current.check = (report) => checked(record, report);
    }
    return drag.current;
  }, [record]);
}

/** With ?live-verify every shown frame is checked by the verifier (for the e2e). */
function checked(record: LiveRecord, report: Report | undefined): void {
  record.verified += 1;
  record.violations += report ? report.violations.length : 1;
  const el = document.querySelector<HTMLElement>('[data-testid=live-frame]');
  if (el) {
    el.dataset.verified = String(record.verified);
    el.dataset.violations = String(record.violations);
  }
}

/** Once the editor's layout settles, the live solver loads the page in idle time, so a drag starts warm. */
function useWarm(drag: () => LiveDrag, main: LiveLayout, doc: EditorDoc, active: boolean): void {
  const settled = main.state.pending === 0 && main.state.page !== undefined;
  useEffect(() => {
    if (!settled || active) return undefined;
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 200));
    const stop = window.cancelIdleCallback ?? window.clearTimeout;
    const id = idle(() => drag().warm(doc), { timeout: 1000 });
    return () => stop(id);
  }, [drag, doc, settled, active]);
}

/** The solved frames, laid out at the canvas width, on the shared preview layer (one drawn per animation frame). */
function useFrames(width: number) {
  const layer = usePreviewLayer<Omit<LiveView, 'since'>>(undefined);
  const wide = useRef(width);
  wide.current = width;
  const { show } = layer;
  const onFrame = useCallback((frame: LiveFrame | undefined): void => show(frame && viewOf(frame, wide.current)), [show]);
  return { layer, onFrame };
}

export function useLiveDrag(doc: EditorDoc, width: number, main: LiveLayout): LiveDragApi {
  const [active, setActive] = useState(false);
  const record = useMemo<LiveRecord>(() => (window.__liveDrag ??= { stats: { solves: 0, frames: 0, work: [], trips: [] }, renders: [], verified: 0, violations: 0 }), []);
  const { layer, onFrame } = useFrames(width);
  const drag = useController(record, onFrame);
  const held = useRef({ on: false, timer: 0 });
  const current = useRef(doc);
  current.current = doc;
  const shown = layer.frame;

  const stop = useCallback((): void => {
    window.clearTimeout(held.current.timer);
    held.current.on = false;
    setActive(false);
  }, []);
  const release = useCallback((): void => {
    stop();
    drag().release();
    layer.cancel();
  }, [drag, stop, layer.cancel]);
  useEffect(() => () => window.clearTimeout(held.current.timer), []);
  useEffect(() => {
    const { page, pending } = main.state;
    if (held.current.on && shown && page && pending === 0 && samePage(page, shown.page)) release();
    if (held.current.on && !shown) release();
  }, [main.state, shown, release]);

  useWarm(drag, main, doc, active);

  const begin = useCallback((): void => {
    if (held.current.on) release();
    setActive(true);
    drag().begin(current.current, current.current.blocks.length > LARGE_PAGE_BLOCKS ? LARGE_PAGE_MS : 0);
  }, [drag, release]);
  const want = useCallback((g: Gesture | undefined): void => drag().want(g), [drag]);
  const cancel = useCallback((): void => {
    stop();
    drag().cancel();
    layer.cancel();
  }, [drag, stop, layer.cancel]);
  const finish = useCallback((): Gesture | undefined => {
    const drop = drag().finish();
    if (!drop?.frame) {
      cancel();
      return drop?.gesture;
    }
    held.current.on = true;
    held.current.timer = window.setTimeout(release, HOLD_MS);
    return drop.gesture;
  }, [drag, release, cancel]);
  const drawn = useCallback((ms: number): void => {
    record.renders.push(ms);
  }, [record]);

  const view = useMemo(() => shown && { ...shown, since: performance.now() }, [shown]);
  return useMemo(() => ({ view, active, begin, want, finish, cancel, drawn }), [view, active, begin, want, finish, cancel, drawn]);
}
