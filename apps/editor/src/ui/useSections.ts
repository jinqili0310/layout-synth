/** Section colours and "Try another layout" for the open page: what the section bar shows and does. */
import { useMemo } from 'react';
import type { EditorDoc, SectionTone } from '../model/doc';
import type { StepId } from '../model/firstSteps';
import type { Placement } from '../model/geometry';
import { anotherSectionVariant, anotherVariant, setSectionVariant, setVariant } from '../model/hints';
import type { DerivedPage } from '../model/page';
import { blockTones, sectionBands, sectionKeys, sectionName, sectionOf, sectionSpans, setSectionTone, type Band, type SectionSpan } from '../model/sections';
import { PAGE_PADDING } from '../export/types';
import type { ScrollView } from '../model/readingSection';
import { useBarSection } from './useBarSection';

const NO_BOXES: readonly never[] = [];

type Change = (update: (doc: EditorDoc) => EditorDoc, coalesce?: string) => void;

export interface Sections {
  /**
   * The section the bar acts on: the selected section, else the selected block's, while it is on screen; else the
   * section at the reading line (readingSection.ts); the first when neither is known.
   */
  key: string;
  name: string;
  /** Its colour. */
  tone: SectionTone;
  bands: readonly Band[];
  /** Every laid-out section's stretch of the page. */
  spans: readonly SectionSpan[];
  tones: ReadonlyMap<string, SectionTone>;
  canTry: boolean;
  /** Reports the canvas's scroll view (Canvas `onView`), so the bar can follow the scroll. */
  onView(view: ScrollView): void;
  setTone(tone: SectionTone): void;
  another(): void;
}

export interface SectionsInput {
  doc: EditorDoc;
  derived: DerivedPage;
  change: Change;
  placement: Placement | undefined;
  selectedId: string | undefined;
  /** The section selected in the outline, which wins over the selected block's. */
  selectedSection?: string;
  /** The canvas scale, to map its scroll view onto the page. */
  scale: number;
  onStep(step: StepId): void;
}

export function useSections({ doc, derived, change, placement, selectedId, selectedSection, scale, onStep }: SectionsInput): Sections {
  const keys = useMemo(() => sectionKeys(doc.blocks), [doc.blocks]);
  const tones = useMemo(() => blockTones(keys, doc.tones), [keys, doc.tones]);
  const bands = useMemo(() => (placement ? sectionBands(placement.boxes, keys, doc.tones, PAGE_PADDING) : []), [placement, keys, doc.tones]);
  const spans = useMemo(() => (placement ? sectionSpans(placement.boxes, keys, PAGE_PADDING) : []), [placement, keys]);
  const bar = useBarSection({ spans, boxes: placement?.boxes ?? NO_BOXES, scale, selectedId, selectedSection });
  const selection = selectedSection ?? (selectedId !== undefined ? keys.get(selectedId) : undefined);
  const key = (selection !== undefined && bar.selectionShown ? selection : bar.scrolled) ?? selection ?? sectionOf(doc.blocks, undefined);
  return {
    key,
    onView: bar.onView,
    name: sectionName(key, doc.blocks),
    spans,
    tone: doc.tones?.[key] ?? 'background',
    bands,
    tones,
    canTry: derived.page.blocks.length > 1,
    setTone: (tone) => change((d) => setSectionTone(d, key, tone)),
    another: () => {
      if (!placement) return;
      const ids = new Set(doc.blocks.filter((b) => keys.get(b.id) === key).map((b) => b.id));
      const own = anotherSectionVariant(derived.page, ids, placement.w);
      onStep('another');
      if (own !== undefined) change((d) => setSectionVariant(d, ids, own));
      else change((d) => setVariant(d, anotherVariant(derived.page, placement.w)));
    },
  };
}
