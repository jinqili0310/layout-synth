/** What a downloaded page carries: its layout, its blocks, and the pictures it shows. */
import type { Block, Heuristic, Layout } from '@layout-synth/layout';

export interface ExportedPage {
  title: string;
  heuristic: Heuristic;
  layout: Layout;
  blocks: Block[];
  /** Picture address by block `src`, for pictures kept in the browser (sent as data URLs). */
  images: Record<string, string>;
}

/** Top and bottom padding of the page, the same as the editor's canvas. */
export const PAGE_PADDING = 40;
