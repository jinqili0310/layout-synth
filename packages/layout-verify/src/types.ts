/**
 * The verifier's own view of the page and layout formats (SPEC 2 and 5), written from the spec.
 * Values only take these types after passing the JSON Schemas (schema.ts).
 */
import type { LaneName } from './data';

export interface TextBlock {
  id: string;
  kind: 'text';
  text: string;
  minWidth?: number;
  maxWidth?: number;
}

export interface HeadingBlock {
  id: string;
  kind: 'heading';
  level: number;
  text: string;
}

export interface ImageBlock {
  id: string;
  kind: 'image';
  src: string;
  alt?: string;
  aspect: number[];
  cropTolerance?: number;
  minWidth?: number;
  maxWidth?: number;
}

export type Block = TextBlock | HeadingBlock | ImageBlock;

export type Heuristic = { kind: 'golden' } | { kind: 'modular'; ratio: string };

export interface Page {
  format: 'layout-page/1';
  heuristic: Heuristic;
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
}

/** A row instance (SPEC 5): one row that exists unchanged at every width from `from` to `to`. */
export interface Row {
  from: number;
  to: number;
  lane: LaneName;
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

export const VIOLATION_CODES = [
  'input.schema', 'input.limit', 'layout.schema', 'layout.format',
  'coverage.width', 'coverage.blocks', 'frame', 'heading.row', 'fill.lane', 'overlap',
  'align.column', 'align.baseline', 'clip.text', 'clip.word', 'clip.crop', 'clip.width',
  'dead.slack', 'snap.font', 'cap.image',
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
