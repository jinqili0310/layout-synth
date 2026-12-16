/**
 * "Try another layout" as a choice: opening the picker lists the section's layouts (model/variants.ts), the current
 * one at once from the canvas and the others as the option solver answers them, in order, each placed at the
 * canvas's width and checked by the verifier. Every option's whole page is kept as solved, so previewing one on
 * the canvas (previewLayer.ts) needs no new solve. Picking commits the previewed option's document as one edit, so
 * one undo step; cancelling drops the preview and changes nothing. The picker closes when the page or the width
 * changes under it.
 */
import type { Block, LayoutPage } from '@layout-synth/layout';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EditorDoc } from '../model/doc';
import type { StepId } from '../model/firstSteps';
import { placeLayout, type PlacedBox, type Placement } from '../model/geometry';
import { distinctOptions, type ShownOption } from '../model/optionLabels';
import { derivePage } from '../model/page';
import { currentStyle, layoutOptions, sectionPart, type LayoutOption } from '../model/variants';
import type { PreviewFrame, PreviewLayer } from './previewLayer';
import { useOptionSolver, type OptionCallbacks, type OptionSolver } from './useOptionSolver';

type Change = (update: (doc: EditorDoc) => EditorDoc, coalesce?: string) => void;

/** An option as solved: the whole page placed, its section's boxes, and the verifier's violations. */
interface Solved {
  placement: Placement;
  blocks: ReadonlyMap<string, Block>;
  boxes: readonly PlacedBox[];
  violations: number | undefined;
  ms: number;
}

interface Open {
  key: string;
  doc: EditorDoc;
  width: number;
  options: LayoutOption[];
  /** By option index: undefined until solved, null when the worker failed on it. */
  solved: (Solved | null | undefined)[];
  /** By option index: whether its verdict is in (or will never come); the current option needs none. */
  checked: boolean[];
  opened: number;
  /** From opening to the last option's layout. */
  readyMs: number | undefined;
  /** From opening to the last option's verdict. */
  allMs: number | undefined;
}

export type PickerOption = ShownOption & Solved;

export interface LayoutPicker {
  /** The section the picker is open on. */
  key: string | undefined;
  options: readonly PickerOption[];
  /** Options still being solved. */
  pending: number;
  /** Solved options still being checked by the verifier. */
  checking: number;
  total: number;
  readyMs: number | undefined;
  allMs: number | undefined;
  open(key: string): void;
  /** Shows an option on the canvas; undefined, or the current option, shows the page itself. */
  preview(option: PickerOption | undefined): void;
  pick(option: PickerOption): void;
  cancel(): void;
}

export interface PickerInput {
  doc: EditorDoc;
  change: Change;
  placement: Placement | undefined;
  blocks: ReadonlyMap<string, Block>;
  layer: PreviewLayer;
  selectedSection: string | undefined;
  onStep(step: StepId): void;
}

const sectionBoxes = (boxes: readonly PlacedBox[], ids: ReadonlySet<string>): PlacedBox[] => boxes.filter((b) => ids.has(b.id));

const frameOf = (option: PickerOption): PreviewFrame | undefined => (option.current ? undefined : { key: option.option.key, placement: option.placement, blocks: option.blocks, violations: option.violations });

/** How long the page must stay unchanged, with a section selected, before the option solver is sent it. */
const WARM_AFTER_MS = 400;

// Its first page is a full solve (seconds on a big page): sending it before the click leaves only the options' edits.
function useWarm(idle: boolean, doc: EditorDoc, solver: OptionSolver): void {
  useEffect(() => {
    if (!idle) return undefined;
    const timer = setTimeout(() => solver.warm(derivePage(doc).drawn), WARM_AFTER_MS);
    return () => clearTimeout(timer);
  }, [idle, doc, solver]);
}

/** The picker as it opens on a section: the current layout solved, the others to come. */
function openState(doc: EditorDoc, key: string, placement: Placement, blocks: ReadonlyMap<string, Block>): Open {
  const options = layoutOptions(doc, key);
  const ids = new Set(sectionPart(doc, key).blocks.map((b) => b.id));
  const current: Solved = { placement, blocks, boxes: sectionBoxes(placement.boxes, ids), violations: undefined, ms: 0 };
  const none = options.length > 1 ? undefined : 0;
  return { key, doc, width: placement.w, options, solved: [current, ...options.slice(1).map(() => undefined)], checked: options.map((_, i) => i === 0), opened: performance.now(), readyMs: none, allMs: none };
}

const settle = (s: Open, i: number): Open => {
  const checked = s.checked.map((c, k) => c || k === i);
  return { ...s, checked, allMs: checked.every(Boolean) ? performance.now() - s.opened : s.allMs };
};

/** Option i's layout placed at the width, then its verdict, into the picker's state. */
function optionCallbacks(pages: readonly LayoutPage[], ids: ReadonlySet<string>, w: number, update: (patch: (s: Open) => Open) => void): OptionCallbacks {
  return {
    onSolved: (i, solved) => {
      const page = pages[i];
      const map = new Map<string, Block>((page?.blocks ?? []).map((b) => [b.id, b]));
      const placed = solved && page ? placeLayout(solved.layout, map, page, w) : undefined;
      const entry: Solved | null = placed && solved ? { placement: placed, blocks: map, boxes: sectionBoxes(placed.boxes, ids), violations: undefined, ms: solved.ms } : null;
      update((s) => {
        const next = { ...s, solved: s.solved.map((e, k) => (k === i + 1 ? entry : e)), readyMs: i === pages.length - 1 ? performance.now() - s.opened : s.readyMs };
        return entry ? next : settle(next, i + 1);
      });
    },
    onVerified: (i, violations) => update((s) => settle({ ...s, solved: s.solved.map((e, k) => (k === i + 1 && e ? { ...e, violations } : e)) }, i + 1)),
  };
}

export function useLayoutPicker({ doc, change, placement, blocks, layer, selectedSection, onStep }: PickerInput): LayoutPicker {
  const [state, setState] = useState<Open | undefined>();
  const solver = useOptionSolver();
  const width = placement?.w;
  const picked = useRef(false);
  const idle = selectedSection !== undefined && state === undefined;

  useWarm(idle, doc, solver);

  const close = useCallback((keepFrame: boolean): void => {
    solver.stop();
    if (!keepFrame) layer.cancel();
    setState(undefined);
  }, [solver, layer]);

  useEffect(() => {
    if (state && (state.doc !== doc || state.width !== width)) close(picked.current);
    picked.current = false;
  }, [state, doc, width, close]);

  const open = useCallback((key: string): void => {
    if (!placement) return;
    const opened = openState(doc, key, placement, blocks);
    setState(opened);
    const pages: LayoutPage[] = opened.options.slice(1).map((o) => derivePage(o.doc).drawn);
    const update = (patch: (s: Open) => Open): void => setState((s) => (s && s.options === opened.options ? patch(s) : s));
    const ids = new Set(sectionPart(doc, key).blocks.map((b) => b.id));
    solver.run(pages, optionCallbacks(pages, ids, placement.w, update));
  }, [doc, placement, blocks, solver]);

  const shown = useShown(state);
  const preview = useCallback((option: PickerOption | undefined): void => layer.show(option && frameOf(option)), [layer]);
  const pick = useCallback((option: PickerOption): void => {
    if (option.current) {
      close(false);
      return;
    }
    layer.show(frameOf(option));
    layer.commit();
    picked.current = true;
    solver.stop();
    onStep('another');
    change(() => option.option.doc);
  }, [close, change, onStep, layer, solver]);

  return {
    key: state?.key, options: shown.options, pending: shown.pending, checking: shown.checking, total: state?.options.length ?? 0, readyMs: state?.readyMs, allMs: state?.allMs,
    open, preview, pick, cancel: useCallback(() => close(false), [close]),
  };
}

/**
 * The solved options in order, up to the first still being solved, without those that look like an earlier one
 * and without any the verifier found a violation in (the solver should give none; the picker never offers one).
 */
function useShown(state: Open | undefined): { options: PickerOption[]; pending: number; checking: number } {
  const style = useMemo(() => (state ? currentStyle(state.doc, state.key) : undefined), [state?.doc, state?.key]);
  return useMemo(() => {
    if (!state) return { options: [], pending: 0, checking: 0 };
    const ready = state.solved.findIndex((e) => e === undefined);
    const prefix = ready < 0 ? state.solved : state.solved.slice(0, ready);
    const solved = prefix.flatMap((e, i) => {
      const option = state.options[i];
      return e && option && !(e.violations !== undefined && e.violations > 0) ? [{ ...e, option }] : [];
    });
    const pending = state.solved.filter((e) => e === undefined).length;
    return { options: distinctOptions(solved, style), pending, checking: state.checked.filter((c) => !c).length - pending };
  }, [state, style]);
}
