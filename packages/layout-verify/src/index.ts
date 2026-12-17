/**
 * @layout-synth/layout-verify: an independent checker for layout/2 output (docs/layout/SPEC.md).
 * It must never import @layout-synth/layout; scripts/check-independence.ts enforces that.
 */
export { verify, type VerifyOptions } from './verify';
export { buildReport, formatReport, DEFAULT_MAX_VIOLATIONS } from './report';
export { breakLines, measureText, wordAdvance, type LineBreak, type MeasuredText } from './text';
export { formStates, pageStates, projectPage, shownEntries, verifyFormStates, type Answers, type FormStates, type PageState, type PageStates, type StateReport } from './form';
export { VIOLATION_CODES } from './types';
export type { Block, Box, FormBlock, FormCondition, FormEntry, FormField, FormRule, FormSection, Frame, FrameRange, Layout, Page, Report, Row, Violation, ViolationCode } from './types';
