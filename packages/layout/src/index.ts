export { LayoutError, type LayoutErrorCode, type PageIssue } from './errors';
export { DENSITIES, LANE_ORDER, PRESET_KEYS, RATIO_ONE, presetFor, presetKey, type LaneName, type PresetData, type TierData } from './data';
export { SPACING_ROLES, spacingSteps, type SpacingOffsets, type SpacingRole } from './steps';
export { spacingProblems, type SpacingProblem } from './spacing';
export { insetOf, spacingFloor } from './insets';
export { boxWidth, frameAt, frameRecord, type WidthFrame } from './frame';
export { breakLines, charsPerLine, countLines, measureText, widestTextUnits, widestWordAdvance, wordAdvance, type LineCount, type MeasuredText } from './text';
export { DEFAULT_FONT, FONTS, UNITS_PER_EM, fontById, pageFonts, type FontData, type PageFonts } from './fonts';
export { solve } from './solve';
export { evaluateLayout, type ChosenRow } from './instances';
export { HINT_MIN_COLUMNS, MAX_ROW_BOXES, MEASURE_RANGE, WEIGHTS, preferredSpan } from './cost';
export { firstBaseline } from './composite';
export { MENU_BUTTON_UNITS, barForm, barLines, barPlace, type BarArrangement, type BarItem, type BarPart, type BarPlace } from './navbar';
export { defaultLane, defaultSpan } from './defaults';
export { SPLITS, nominalSpans, placeRow, ratioTier, siblingRatio, splitWidths } from './ratio';
export type { RowChoice } from './row';
export { createSolver, solveAt, type EditResult, type LayoutDiff, type SolvedRow, type Solver, type WidthSolution } from './solver';
export { layoutAt, serializeLayout } from './serialize';
export { requireValidPage, validatePage } from './validate';
export type * from './types.generated';
export {
  COMPOSITE_KINDS, breakChips, columnSlots, compositeNeed, compositeParts, isComposite, partLayout, plotLines,
  type CompositeBlock, type CompositeKind, type Part, type PartBox, type PartGrid,
} from './composite';
export { SECTION_STYLES, STYLE_LABELS, applyStyle, isFixedBlock, isSectionStyle, stylesFor, type SectionStyle, type StyleBlock } from './styles';
