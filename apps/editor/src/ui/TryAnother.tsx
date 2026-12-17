/**
 * "Try another layout" in the editor: the picker (useLayoutPicker.ts, LayoutPicker.tsx) and the preview layer it
 * draws on (previewLayer.ts). While an option is previewed the canvas draws its page, `placement` and `blocks`
 * here, in place of the editor's own; otherwise these are the editor's own.
 */
import type { Block } from '@layout-synth/layout';
import { useMemo, useRef, type RefObject } from 'react';
import type { EditorDoc } from '../model/doc';
import type { StepId } from '../model/firstSteps';
import type { Placement } from '../model/geometry';
import type { Placeholder } from '../model/page';
import { blockTones, sectionKeys, sectionName } from '../model/sections';
import type { Pack } from '../theme/packs';
import { LayoutPicker } from './LayoutPicker';
import { usePreviewLayer, type PreviewLayer } from './previewLayer';
import { useLayoutPicker, type LayoutPicker as Picker } from './useLayoutPicker';

export interface TryAnother {
  layer: PreviewLayer;
  picker: Picker;
  opener: RefObject<HTMLButtonElement | null>;
  /** What the canvas draws: the previewed option's page, or the editor's. */
  placement: Placement | undefined;
  blocks: ReadonlyMap<string, Block>;
}

export interface TryAnotherInput {
  doc: EditorDoc;
  change(update: (doc: EditorDoc) => EditorDoc, coalesce?: string): void;
  placement: Placement | undefined;
  blocks: ReadonlyMap<string, Block>;
  /** The selected section, whose "Try another layout" may be clicked next: the option solver is warmed for it. */
  selectedSection: string | undefined;
  onStep(step: StepId): void;
}

export function useTryAnother(input: TryAnotherInput): TryAnother {
  const layer = usePreviewLayer(input.placement);
  const picker = useLayoutPicker({ ...input, layer });
  const opener = useRef<HTMLButtonElement>(null);
  const frame = layer.frame;
  return { layer, picker, opener, placement: frame?.placement ?? input.placement, blocks: frame?.blocks ?? input.blocks };
}

interface PickerLook {
  tryAnother: TryAnother;
  doc: EditorDoc;
  pack: Pack;
  placeholders: ReadonlyMap<string, Placeholder>;
  captions: ReadonlyMap<string, Placeholder>;
}

export function TryAnotherPicker({ tryAnother, doc, pack, placeholders, captions }: PickerLook) {
  const { picker, opener } = tryAnother;
  const key = picker.key;
  const width = tryAnother.placement?.w;
  const tones = useMemo(() => blockTones(sectionKeys(doc.blocks), doc.tones), [doc.blocks, doc.tones]);
  if (key === undefined || width === undefined) return null;
  return (
    <LayoutPicker
      name={sectionName(key, doc.blocks)} picker={picker} opener={opener} pack={pack}
      tone={doc.tones?.[key] ?? 'background'} tones={tones} placeholders={placeholders} captions={captions} width={width} switchMs={tryAnother.layer.switchMs}
    />
  );
}
