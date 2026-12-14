/**
 * The selected gap and the spacing edits (docs/editor/spacing.md): selecting a gap deselects the block and opens
 * the Style tab's spacing ladder; a drag, the ladder's buttons and Alt+Up/Down set a role's step, each as one undo
 * step. A step the spacing rules refuse is never applied; its reason is shown instead.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SpacingRole } from '@layout-synth/layout';
import type { EditorDoc } from '../model/doc';
import type { GapRect } from '../model/gaps';
import { stepRole, stepsOf, withSteps, type Steps } from '../model/spacing';
import type { GapProps } from './Canvas';
import { useSpacingPreview } from './useSpacingPreview';

export interface Gaps {
  props: GapProps;
  selected: GapRect | undefined;
  /** Why the last step was refused (cleared by the next spacing edit). */
  refused: { role: SpacingRole; message: string } | undefined;
  clear(): void;
  /** One step of `role` (the selected gap's role by default) up (+1) or down (-1). */
  step(delta: number, role?: SpacingRole): boolean;
}

export function useGaps(doc: EditorDoc, change: (update: (d: EditorDoc) => EditorDoc, coalesce?: string) => void, width: number, opts: { blockSelected: boolean; onSelect(): void }): Gaps {
  const [selected, setSelected] = useState<GapRect | undefined>();
  const [refused, setRefused] = useState<Gaps['refused']>();
  const steps = useMemo(() => stepsOf(doc), [doc]);
  const preview = useSpacingPreview(doc, width);
  const { blockSelected, onSelect } = opts;
  useEffect(() => {
    if (blockSelected) setSelected(undefined);
  }, [blockSelected]);
  useEffect(() => setSelected(undefined), [doc.id]);

  const commit = useCallback((next: Steps): void => {
    setRefused(undefined);
    change((d) => withSteps(d, next));
  }, [change]);
  const select = useCallback((gap: GapRect): void => {
    setSelected(gap);
    onSelect();
  }, [onSelect]);
  const step = useCallback((delta: number, role?: SpacingRole): boolean => {
    const r = role ?? selected?.role;
    if (!r) return false;
    const out = stepRole(doc.heuristic, steps, r, delta);
    if (!out.ok) {
      setRefused({ role: r, message: out.message });
      return true;
    }
    commit(out.steps);
    return true;
  }, [doc.heuristic, steps, selected, commit]);

  const props = useMemo<GapProps>(() => ({ heuristic: doc.heuristic, steps, selected, preview, onSelect: select, onCommit: commit }), [doc.heuristic, steps, selected, preview, select, commit]);
  return { props, selected, refused, clear: () => setSelected(undefined), step };
}
