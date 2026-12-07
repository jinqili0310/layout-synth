/**
 * @layout-synth/layout-verify: an independent checker for layout/2 output (docs/layout/SPEC.md).
 * It must never import @layout-synth/layout; scripts/check-independence.ts enforces that.
 */
export { verify, type VerifyOptions } from './verify';
export { buildReport, formatReport, DEFAULT_MAX_VIOLATIONS } from './report';
export { breakLines, measureText, wordAdvance, type LineBreak, type MeasuredText } from './text';
export { VIOLATION_CODES } from './types';
export type { Block, Box, Frame, FrameRange, Layout, Page, Report, Row, Violation, ViolationCode } from './types';
