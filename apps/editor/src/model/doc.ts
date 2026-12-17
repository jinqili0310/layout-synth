/**
 * The editor's document: what the user typed, before it becomes a layout page. Text is kept as typed (the page
 * gets the normalised form, page.ts), so a block can be empty or hold a character the font cannot draw while
 * the user is still typing.
 */
import type { Composition, Heuristic, SectionStyle, SpacingOffsets } from '@layout-synth/layout';
import type { SectionColour } from '../theme/packs';
import type { DocComposite } from './compositeDoc';

export type { DocComposite } from './compositeDoc';

/** Layout hints (SPEC 2.6): set by "+" on a block's right edge and by resizing it. */
export interface DocHints {
  beside?: boolean;
  span?: number;
  /** The cost profile of the rows the block starts (SPEC 2.6), set by the section's "Try another layout". */
  variant?: number;
}

export interface DocText extends DocHints {
  id: string;
  kind: 'text';
  text: string;
  minWidth?: number;
  maxWidth?: number;
}

export interface DocHeading {
  id: string;
  kind: 'heading';
  variant?: number;
  level: 1 | 2 | 3;
  text: string;
}

export interface DocImage extends DocHints {
  id: string;
  kind: 'image';
  src: string;
  alt?: string;
  /** SPEC 2.2: words under the picture. Absent: no caption; "" while the caption is being written (not laid out). */
  caption?: string;
  aspect: [number, number];
  cropTolerance?: number;
  minWidth?: number;
  maxWidth?: number;
  /** SPEC 2.8: run into the page margin (absent: the composition's default). */
  bleed?: boolean;
  /** SPEC 2.8: cut the edge facing its neighbour on a slant (absent: the composition's default). */
  slant?: boolean;
}

export type DocBlock = DocText | DocHeading | DocImage | DocComposite;

/** Blocks typed into on the canvas; the others are changed in the Block tab. */
export function isTypedBlock(block: DocBlock | undefined): block is DocText | DocHeading {
  return block !== undefined && (block.kind === 'text' || block.kind === 'heading');
}

export interface EditorDoc {
  id: string;
  title: string;
  heuristic: Heuristic;
  /** The page's cost profile (SPEC 2.6), changed by "Try another layout"; absent means 0. */
  variant?: number;
  /** Spacing density (SPEC 2.1); absent means normal, so a normal page's bytes do not change. */
  density?: 'tight' | 'roomy';
  /** How the page is composed (SPEC 2.8); absent means calm, so older pages' bytes do not change. */
  composition?: Composition;
  /** Per-role spacing steps (SPEC 2.1, model/spacing.ts); absent unless they differ from a density preset. */
  spacing?: SpacingOffsets;
  /** The theme pack's id (theme/packs.ts); absent means Classic, so older docs' bytes do not change. */
  theme?: string;
  /** Section colours by section key (sections.ts), as role names; background sections are not listed. */
  tones?: Record<string, SectionTone>;
  /** Section layout styles by section key (variants.ts); absent until a style is picked, so older docs' bytes do not change. */
  styles?: Record<string, StyleChoice>;
  blocks: DocBlock[];
}

/** A section's picked style, and its blocks' order before any style, which every style is computed from. */
export interface StyleChoice {
  style: SectionStyle;
  order: string[];
}

/** A section colour: a role name of the pack (docs/editor/themes.md). */
export type SectionTone = SectionColour;

export type NewBlockKind = 'text' | 'h1' | 'h2' | 'h3';

export const HEURISTIC_CHOICES: readonly { key: string; label: string; heuristic: Heuristic }[] = [
  { key: 'golden', label: 'Golden ratio (1.618)', heuristic: { kind: 'golden' } },
  { key: 'minor-third', label: 'Modular: minor third (1.2)', heuristic: { kind: 'modular', ratio: 'minor-third' } },
  { key: 'major-third', label: 'Modular: major third (1.25)', heuristic: { kind: 'modular', ratio: 'major-third' } },
  { key: 'perfect-fourth', label: 'Modular: perfect fourth (1.333)', heuristic: { kind: 'modular', ratio: 'perfect-fourth' } },
  { key: 'augmented-fourth', label: 'Modular: augmented fourth (1.414)', heuristic: { kind: 'modular', ratio: 'augmented-fourth' } },
  { key: 'perfect-fifth', label: 'Modular: perfect fifth (1.5)', heuristic: { kind: 'modular', ratio: 'perfect-fifth' } },
];

export function heuristicKey(heuristic: Heuristic): string {
  return heuristic.kind === 'golden' ? 'golden' : heuristic.ratio;
}

export function heuristicFromKey(key: string): Heuristic {
  return HEURISTIC_CHOICES.find((choice) => choice.key === key)?.heuristic ?? { kind: 'golden' };
}

/** A text or heading block with empty text, ready for typing. */
export function emptyBlock(id: string, kind: NewBlockKind): DocBlock {
  if (kind === 'text') return { id, kind: 'text', text: '' };
  const level = kind === 'h1' ? 1 : kind === 'h2' ? 2 : 3;
  return { id, kind: 'heading', level, text: '' };
}

export function emptyDoc(id: string, title: string): EditorDoc {
  return { id, title, heuristic: { kind: 'golden' }, blocks: [] };
}
