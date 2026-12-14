/** Section colours and "Try another layout" for the open page: what the section bar shows and does. */
import { useMemo } from 'react';
import type { EditorDoc, SectionTone } from '../model/doc';
import type { StepId } from '../model/firstSteps';
import type { Placement } from '../model/geometry';
import { anotherVariant, setVariant } from '../model/hints';
import type { DerivedPage } from '../model/page';
import { blockTones, sectionBands, sectionKeys, sectionOf, setSectionTone, type Band } from '../model/sections';
import { PAGE_PADDING } from '../export/types';

type Change = (update: (doc: EditorDoc) => EditorDoc, coalesce?: string) => void;

export interface Sections {
  /** The colour of the selected block's section (the first section when nothing is selected). */
  tone: SectionTone;
  bands: readonly Band[];
  tones: ReadonlyMap<string, SectionTone>;
  canTry: boolean;
  setTone(tone: SectionTone): void;
  another(): void;
}

export interface SectionsInput {
  doc: EditorDoc;
  derived: DerivedPage;
  change: Change;
  placement: Placement | undefined;
  selectedId: string | undefined;
  onStep(step: StepId): void;
}

export function useSections({ doc, derived, change, placement, selectedId, onStep }: SectionsInput): Sections {
  const keys = useMemo(() => sectionKeys(doc.blocks), [doc.blocks]);
  const tones = useMemo(() => blockTones(keys, doc.tones), [keys, doc.tones]);
  const bands = useMemo(() => (placement ? sectionBands(placement.boxes, keys, doc.tones, PAGE_PADDING) : []), [placement, keys, doc.tones]);
  const key = sectionOf(doc.blocks, selectedId);
  return {
    tone: doc.tones?.[key] ?? 'background',
    bands,
    tones,
    canTry: derived.page.blocks.length > 1,
    setTone: (tone) => change((d) => setSectionTone(d, key, tone)),
    another: () => {
      if (!placement) return;
      const variant = anotherVariant(derived.page, placement.w);
      onStep('another');
      change((d) => setVariant(d, variant));
    },
  };
}
