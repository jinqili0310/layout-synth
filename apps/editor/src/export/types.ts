/** What a downloaded page carries: its layout, its blocks, the pictures it shows, and where its links go. */
import type { Block, Density, Fonts, Heuristic, Layout, SpacingOffsets } from '@layout-synth/layout';
import type { BackToTop } from '../model/backToTop';
import type { SectionTone } from '../model/doc';
import type { LogoImage } from '../model/logo';
import type { PageTargets } from './targets';

/** The page's links (targets.ts) and the site around it. */
export interface LiveData extends PageTargets {
  /** The page's id in the site. */
  id: string;
  /** File name by page id, for a download's links to its sibling pages (fileNameFor). */
  files: Record<string, string>;
  /** The page an order or a sent form ends on. */
  thanks?: string;
  /** The site's "Back to top" button (topButton.ts); absent means none. */
  backToTop?: BackToTop;
  /** The site's uploaded logo (model/logo.ts): it paints the brand marks and is the file's icon. */
  logo?: LogoImage;
}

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
  /** The rest of the solver's page (SPEC 2.1), so the layout can be checked again from the file. */
  variant?: number;
  fonts?: Fonts;
  live?: LiveData;
}

/** Preview's other pages, which the page's links open without leaving it, and each Look's CSS by pack id. */
export interface SiteBundle {
  pages: ExportedPage[];
  themes: Record<string, string>;
}

/** Top and bottom padding of the page, the same as the editor's canvas. */
export const PAGE_PADDING = 40;
