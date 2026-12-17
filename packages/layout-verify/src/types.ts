/**
 * The verifier's own view of the page and layout formats (SPEC 2 and 5), written from the spec.
 * Values only take these types after passing the JSON Schemas (schema.ts).
 */
import type { LaneName } from './data';
import type { Density } from './scales';

/** Layout hints of SPEC 2.6: costs only, so the verifier checks their values and nothing else. */
export interface Hints {
  beside?: boolean;
  span?: number;
  /** The cost profile of the rows the block starts (SPEC 2.6); 0..3. */
  variant?: number;
}

export interface TextBlock extends Hints {
  id: string;
  kind: 'text';
  text: string;
  minWidth?: number;
  maxWidth?: number;
}

export interface HeadingBlock {
  id: string;
  kind: 'heading';
  variant?: number;
  level: number;
  text: string;
}

export interface ImageBlock extends Hints {
  id: string;
  kind: 'image';
  src: string;
  alt?: string;
  /** SPEC 2.2: words drawn under the picture, inside the box (3.4). */
  caption?: string;
  aspect: number[];
  cropTolerance?: number;
  minWidth?: number;
  maxWidth?: number;
  /** SPEC 2.8: absent means true in a daring composition, false otherwise. */
  bleed?: boolean;
  slant?: boolean;
}

/** The builder blocks of SPEC 2.5; each is drawn as a stack of parts measured with the text model. */
export type CompositeBlock = Hints & (
  | { id: string; kind: 'list'; style: 'bulleted' | 'numbered'; items: string[] }
  | { id: string; kind: 'quote'; text: string; cite?: string }
  | { id: string; kind: 'qa'; question: string; answer: string }
  | { id: string; kind: 'divider' }
  | { id: string; kind: 'buttons'; labels: string[] }
  | { id: string; kind: 'menu'; brand: string; links: string[]; arrangement?: 'split' | 'middle' | 'centred' | 'button' | 'compact'; logo?: number }
  | { id: string; kind: 'card'; title: string; text: string; icon?: string }
  | { id: string; kind: 'number'; value: string; label: string }
  | { id: string; kind: 'price'; plan: string; amount: string; period?: string; features: string[] }
  | { id: string; kind: 'chart'; title: string; bars: { label: string; value: number }[] }
  | { id: string; kind: 'rating'; question: string }
  | { id: string; kind: 'steps'; title?: string; steps: string[] }
  | FormBlock
  | {
    id: string; kind: 'footer'; brand?: string; text: string; linksTitle?: string; links: string[];
    helpTitle?: string; help?: string[]; note?: string; mark?: true; tagline?: string; contact?: string[];
    social?: string[]; arrangement?: 'columns' | 'centred' | 'row';
  }
  | { id: string; kind: 'banner'; items: string[] }
  | { id: string; kind: 'hero'; title: string; text?: string; labels: string[] });

export type Block = TextBlock | HeadingBlock | ImageBlock | CompositeBlock;

/** SPEC 2.5, Forms. */
export type FormFieldType = 'short' | 'long' | 'email' | 'phone' | 'number' | 'date' | 'radio' | 'dropdown' | 'checkboxes' | 'yesno';
export type FormOp = 'is' | 'is-not' | 'any-of' | 'contains' | 'answered' | 'empty' | 'more-than' | 'less-than';
export interface FormRule { field: string; op: FormOp; value?: string | number | string[] }
export interface FormCondition { match?: 'all' | 'any'; rules: FormRule[] }
export interface FormField {
  id: string; type: FormFieldType; label: string; help?: string; placeholder?: string; required?: boolean; options?: string[]; when?: FormCondition;
}
export interface FormSection { id: string; section: string; when?: FormCondition }
export type FormEntry = string | FormField | FormSection;
export interface FormBlock extends Hints { id: string; kind: 'form'; title: string; fields: FormEntry[]; submit: string }

/** SPEC 2.8; absent means calm. */
export type Composition = 'calm' | 'lively' | 'daring';

export type Heuristic = { kind: 'golden' } | { kind: 'modular'; ratio: string };

export interface Page {
  format: 'layout-page/1';
  heuristic: Heuristic;
  /** Spacing density (SPEC 2.1); absent means normal. */
  density?: Density;
  /** Per-role spacing-scale steps on top of the density (SPEC 2.1); absent fields are 0. */
  spacing?: Partial<Record<'margin' | 'gutter' | 'rowGap' | 'sectionGap', number>>;
  variant?: number;
  /** The page's fonts (SPEC 2.7); absent fields are the default font. */
  fonts?: { display?: string; body?: string };
  composition?: Composition;
  blocks: Block[];
}

export interface Frame {
  columns: number;
  margin: number;
  gutter: number;
  rowGap: number;
  sectionGap: number;
  baseline: number;
}

export interface Box {
  block: string;
  col: number;
  span: number;
  fontSize?: number;
  /** Image boxes only (SPEC 2.8, 5.1): the sides drawn one margin wider. */
  bleed?: 'left' | 'right' | 'both';
  /** Image boxes only (SPEC 2.8, 5.1): the edge cut on a slant. */
  slant?: 'left' | 'right' | 'bottom';
}

/** A row instance (SPEC 5): one row that exists unchanged at every width from `from` to `to`. */
export interface Row {
  from: number;
  to: number;
  lane: LaneName;
  /** A ratio row (SPEC 3.6): its two boxes meet at the guide for r^|split|. */
  split?: number;
  /** A centred row (SPEC 2.8, 5.1): its boxes draw their content in the middle of its height. */
  align?: 'centre';
  height: number[][];
  boxes: Box[];
}

export interface FrameRange {
  from: number;
  to: number;
  frame: Frame;
}

export interface Layout {
  format: 'layout/2';
  frames: FrameRange[];
  rows: Row[];
}

/** Every violation code, in the order of the SPEC 6 tables (the order reports are sorted in, SPEC 9). */
export const VIOLATION_CODES = [
  'input.schema', 'input.limit', 'layout.schema', 'layout.format',
  'coverage.width', 'coverage.blocks', 'frame', 'inset', 'snap.font',
  'align.column', 'overlap', 'fill.lane', 'heading.row', 'alone.row', 'default.lane', 'ratio.split', 'align.firstBaseline',
  'align.centre', 'run.span', 'image.bleed', 'image.slant',
  'align.baseline', 'clip.text', 'clip.word', 'dead.slack', 'dead.centre', 'align.needless', 'clip.crop', 'clip.width', 'cap.image', 'ratio.siblings',
] as const;

export type ViolationCode = (typeof VIOLATION_CODES)[number];

export interface Violation {
  code: ViolationCode;
  block?: string;
  from: number;
  to: number;
  details: string;
}

export interface Report {
  format: 'layout-report/1';
  ok: boolean;
  truncated: boolean;
  counts: Partial<Record<ViolationCode, number>>;
  violations: Violation[];
}

export function presetKey(heuristic: Heuristic): string {
  return heuristic.kind === 'golden' ? 'golden' : heuristic.ratio;
}
