/** What a downloaded page carries: its layout, its blocks, and the pictures it shows. */
import type { Block, Density, Heuristic, Layout, SpacingOffsets } from '@layout-synth/layout';
import type { SectionTone } from '../model/doc';

export interface ExportedPage {
  title: string;
  heuristic: Heuristic;
  /** Absent means normal (SPEC 2.1). */
  density?: Density;
  /** Per-role spacing steps (SPEC 2.1). */
  spacing?: SpacingOffsets;
  layout: Layout;
  blocks: Block[];
  /** Picture address by block `src`, for pictures kept in the browser (sent as data URLs). */
  images: Record<string, string>;
  /** Section colours (sections.ts): the section key of each block, and the colour of each coloured section. */
  sections?: Record<string, string>;
  tones?: Record<string, SectionTone>;
  /** Theme pack id (docs/editor/themes.md); absent means the classic pack. Its colours paint; its fonts break the lines. */
  theme?: string;
}

/** Top and bottom padding of the page, the same as the editor's canvas. */
export const PAGE_PADDING = 40;
