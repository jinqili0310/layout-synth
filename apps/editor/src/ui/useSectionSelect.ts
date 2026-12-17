/**
 * The selected section (UI state, never saved): a click on a section row in the outline selects it; selecting a
 * block or a gap, Escape and a click on the page background clear it. "Add block" at the end of a section and
 * "+ New section" between sections go through the editor's insert path, so each is one undo step.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { EditorDoc } from '../model/doc';
import { insertionIndex } from '../model/insertion';
import { sectionEnd, sectionGroups, type NewSectionSpot, type SectionGroup } from '../model/sections';
import type { Editing } from './useEditing';

export interface SectionSelect {
  /** The selected section's key, while that section is still on the page. */
  key: string | undefined;
  groups: readonly SectionGroup[];
  select(key: string): void;
  clear(): void;
  /** Opens the palette with the insertion point after the section's last block. */
  addTo(group: SectionGroup): void;
  /** Opens a section at `spot` with a new heading, and starts typing its name. */
  open(spot: NewSectionSpot): void;
}

export interface SectionSelectInput {
  doc: EditorDoc;
  editing: Editing;
  /** A gap is selected (which clears the section), and how to clear it. */
  gapSelected: boolean;
  clearGap(): void;
  showAdd(): void;
  /** Scrolls the canvas to a block. */
  reveal(id: string): void;
}

export function useSectionSelect({ doc, editing, gapSelected, clearGap, showAdd, reveal }: SectionSelectInput): SectionSelect {
  const [selected, setSelected] = useState<string | undefined>();
  const groups = useMemo(() => sectionGroups(doc.blocks), [doc.blocks]);
  const { selectedId, select: selectBlock, setInsertion, edits } = editing;
  useEffect(() => {
    if (selectedId !== undefined || gapSelected) setSelected(undefined);
  }, [selectedId, gapSelected]);
  const select = useCallback((key: string) => {
    selectBlock(undefined);
    clearGap();
    setSelected(key);
    const first = groups.find((g) => g.key === key)?.ids[0];
    if (first !== undefined) reveal(first);
  }, [selectBlock, clearGap, groups, reveal]);
  const clear = useCallback(() => setSelected(undefined), []);
  const addTo = useCallback((group: SectionGroup) => {
    select(group.key);
    setInsertion(sectionEnd(group));
    showAdd();
  }, [select, setInsertion, showAdd]);
  const open = useCallback((spot: NewSectionSpot) => {
    setSelected(undefined);
    clearGap();
    edits.add('h2', insertionIndex(doc, spot.at, undefined));
  }, [clearGap, doc, edits]);
  const free = selectedId === undefined && !gapSelected;
  const key = free && selected !== undefined && groups.some((g) => g.key === selected) ? selected : undefined;
  return { key, groups, select, clear, addTo, open };
}
