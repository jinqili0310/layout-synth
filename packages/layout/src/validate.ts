/** Input validation (SPEC 2): the schema's shape rules and the limits of section 2.4, with one issue per break. */
import { DENSITIES, LIMITS, UNITS_PER_EM, pair } from './data';
import { LayoutError, type PageIssue } from './errors';
import { FONTS } from './fonts';
import { spacingProblems } from './spacing';
import { SPACING_OFFSET_RANGE, SPACING_ROLES, type SpacingOffsets } from './steps';
import { widestWordAdvance } from './text';
import { COMPOSITE_RULES, compositeIssue } from './validate-composite';
import type { Block, Density, Heuristic, LayoutPage } from './types.generated';

type Record_ = Record<string, unknown>;

const RATIOS = new Set(['minor-third', 'major-third', 'perfect-fourth', 'augmented-fourth', 'perfect-fifth']);
const ID = new RegExp(LIMITS.idPattern);
const WORDS = /^[\u0021-\u007E\u00A1-\u00AC\u00AE-\u00FF]+( [\u0021-\u007E\u00A1-\u00AC\u00AE-\u00FF]+)*$/;
const FIELDS: Readonly<Record<string, readonly string[]>> = {
  text: ['id', 'kind', 'text', 'minWidth', 'maxWidth', 'beside', 'span', 'variant'],
  heading: ['id', 'kind', 'level', 'text', 'variant'],
  image: ['id', 'kind', 'src', 'alt', 'caption', 'aspect', 'cropTolerance', 'minWidth', 'maxWidth', 'beside', 'span', 'variant', 'bleed', 'slant'],
  ...Object.fromEntries(Object.entries(COMPOSITE_RULES).map(([kind, rules]) => [kind, ['id', 'kind', ...Object.keys(rules), 'beside', 'span', 'variant']])),
};
const MAX_WIDTH_BOUND = 100000;
const COMPOSITIONS: readonly unknown[] = ['calm', 'lively', 'daring'];

function isRecord(value: unknown): value is Record_ {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isInt(value: unknown, lo: number, hi: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= lo && value <= hi;
}

function isString(value: unknown, minLength: number, maxLength: number): value is string {
  return typeof value === 'string' && value.length >= minLength && value.length <= maxLength;
}

function issue(rule: string, message: string, block?: string): PageIssue {
  return block === undefined ? { rule, message } : { block, rule, message };
}

function heuristicIsValid(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const keys = Object.keys(value).sort().join(',');
  if (value.kind === 'golden') return keys === 'kind';
  return value.kind === 'modular' && keys === 'kind,ratio' && typeof value.ratio === 'string' && RATIOS.has(value.ratio);
}

/** The shape of `spacing` (SPEC 2.1): an object of integer steps in range, keyed by spacing role. */
function spacingShapeIssue(value: unknown): PageIssue | undefined {
  const [lo, hi] = SPACING_OFFSET_RANGE;
  const roles: readonly string[] = SPACING_ROLES;
  if (!isRecord(value)) return issue('page.spacing', 'spacing must be an object');
  const extra = Object.keys(value).filter((k) => !roles.includes(k));
  if (extra.length > 0) return issue('page.spacing', `unknown spacing field ${extra.join(', ')}; the fields are ${SPACING_ROLES.join(', ')}`);
  const bad = SPACING_ROLES.find((role) => value[role] !== undefined && !isInt(value[role], lo, hi));
  return bad === undefined ? undefined : issue('page.spacing', `spacing.${bad} must be an integer in ${lo}..${hi}`);
}

/** The density and spacing rules of SPEC 2.1 and 3.5, once the heuristic is known to be valid. */
function spacingIssues(input: Record_, heuristicOk: boolean): PageIssue[] {
  if (input.density !== undefined && !(DENSITIES as readonly unknown[]).includes(input.density)) {
    return [issue('page.density', `density must be one of ${DENSITIES.join(', ')}`)];
  }
  if (input.spacing === undefined) return [];
  const shape = spacingShapeIssue(input.spacing);
  if (shape || !heuristicOk) return shape ? [shape] : [];
  // Safe: the checks above have established both types.
  const heuristic = input.heuristic as Heuristic;
  const density = input.density as Density | undefined;
  const spacing = input.spacing as SpacingOffsets;
  return spacingProblems(heuristic, density, spacing).map((p) => issue(p.rule, p.message));
}

/** The shape of `fonts` (SPEC 2.7): an object whose optional `display` and `body` name bundled fonts. */
function fontsIssue(value: unknown): PageIssue | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value)) return issue('page.fonts', 'fonts must be an object');
  const extra = Object.keys(value).filter((k) => k !== 'display' && k !== 'body');
  if (extra.length > 0) return issue('page.fonts', `unknown fonts field ${extra.join(', ')}; the fields are display, body`);
  const ids = FONTS.map((font) => font.id as string);
  const bad = (['display', 'body'] as const).find((k) => value[k] !== undefined && !ids.includes(value[k] as string));
  return bad === undefined ? undefined : issue('page.fonts', `fonts.${bad} must be one of ${ids.join(', ')}`);
}

function pageIssues(input: Record_): PageIssue[] {
  const out: PageIssue[] = [];
  const extra = Object.keys(input).filter((k) => !['format', 'heuristic', 'blocks', 'variant', 'density', 'spacing', 'fonts', 'composition'].includes(k));
  if (extra.length > 0) out.push(issue('page.shape', `unknown page field ${extra.join(', ')}`));
  if (input.format !== 'layout-page/1') out.push(issue('page.format', 'format must be "layout-page/1"'));
  const heuristicOk = heuristicIsValid(input.heuristic);
  if (!heuristicOk) out.push(issue('page.heuristic', 'heuristic must be {"kind":"golden"} or {"kind":"modular","ratio":<a supported ratio>}'));
  const variants = LIMITS.hints.variants;
  if (input.variant !== undefined && !isInt(input.variant, 0, variants - 1)) out.push(issue('page.variant', `variant must be an integer in 0..${variants - 1}`));
  if (input.composition !== undefined && !COMPOSITIONS.includes(input.composition)) out.push(issue('page.composition', 'composition must be "calm", "lively" or "daring"'));
  out.push(...spacingIssues(input, heuristicOk));
  const fonts = fontsIssue(input.fonts);
  if (fonts) out.push(fonts);
  if (!Array.isArray(input.blocks)) out.push(issue('page.blocks', 'blocks must be an array'));
  else if (input.blocks.length > LIMITS.maxBlocks) out.push(issue('page.blocks', `at most ${LIMITS.maxBlocks} blocks are allowed, got ${input.blocks.length}`));
  return out;
}

function textIssue(block: Record_, maxChars: number, maxEm: readonly number[]): [string, string] | undefined {
  const { text } = block;
  if (typeof text !== 'string' || !WORDS.test(text)) return ['text.words', 'text must be words of supported characters separated by single spaces'];
  if (text.length > maxChars) return ['text.length', `text has ${text.length} characters, the limit is ${maxChars}`];
  const [num, den] = pair(maxEm, 'limits maxWordEm');
  const wide = text.split(' ').find((word) => widestWordAdvance(word) * den > num * UNITS_PER_EM);
  return wide === undefined ? undefined : ['text.word-width', `word "${wide.slice(0, 40)}" is wider than ${num}/${den} em`];
}

/** An image's caption (SPEC 2.2, 2.4): words, at most `captionChars`, each word at most `captionWordEm`. */
function captionIssue(block: Record_): [string, string] | undefined {
  if (block.caption === undefined) return undefined;
  const found = textIssue({ text: block.caption }, LIMITS.image.captionChars, LIMITS.image.captionWordEm);
  return found && [found[0].replace('text.', 'caption.'), `caption: ${found[1].replace(/^text /, '')}`];
}

function imageIssue(block: Record_): [string, string] | undefined {
  const { image } = LIMITS;
  if (!isString(block.src, 1, 2048) || (block.alt !== undefined && !isString(block.alt, 0, 500))) return ['block.shape', 'src must be 1 to 2048 characters and alt at most 500'];
  const aspect = block.aspect;
  if (!Array.isArray(aspect) || aspect.length !== 2 || !aspect.every((v) => isInt(v, 1, image.aspectTermMax))) {
    return ['image.aspect', `aspect must be two integers in 1..${image.aspectTermMax}`];
  }
  const [an, ad] = pair(aspect, 'aspect');
  const [minN, minD] = pair(image.minAspect, 'limits minAspect');
  const [maxN, maxD] = pair(image.maxAspect, 'limits maxAspect');
  if (an * minD < minN * ad || an * maxD > maxN * ad) return ['image.aspect-range', `aspect ${an}:${ad} is outside ${minN}:${minD} to ${maxN}:${maxD}`];
  const t = block.cropTolerance ?? image.cropToleranceDefault;
  const [tLo, tHi] = pair(image.cropToleranceRange, 'limits cropToleranceRange');
  if (!isInt(t, tLo, tHi)) return ['image.crop-tolerance', `cropTolerance must be an integer percent in ${tLo}..${tHi}`];
  const [sqN, sqD] = pair(image.minCroppedAspect, 'limits minCroppedAspect');
  if ((block.bleed !== undefined && typeof block.bleed !== 'boolean') || (block.slant !== undefined && typeof block.slant !== 'boolean')) return ['image.composition', 'bleed and slant must be true or false'];
  if (an * (100 + t) * sqD < 100 * ad * sqN) return ['image.square-crop', `aspect ${an}:${ad} cannot be cropped to ${sqN}:${sqD} or wider within ${t}%`];
  return undefined;
}

function widthIssue(block: Record_): [string, string] | undefined {
  const { minWidthAtMost, maxWidthAtLeast } = LIMITS.boxWidth;
  if (block.minWidth !== undefined && !isInt(block.minWidth, 0, minWidthAtMost)) return ['block.min-width', `minWidth must be an integer in 0..${minWidthAtMost}`];
  if (block.maxWidth !== undefined && !isInt(block.maxWidth, maxWidthAtLeast, MAX_WIDTH_BOUND)) return ['block.max-width', `maxWidth must be an integer of at least ${maxWidthAtLeast}`];
  return undefined;
}

function hintIssue(block: Record_): [string, string] | undefined {
  const columns = LIMITS.hints.spanColumns;
  if (block.beside !== undefined && typeof block.beside !== 'boolean') return ['block.beside', 'beside must be true or false'];
  if (block.span !== undefined && !isInt(block.span, 1, columns)) return ['block.span', `span must be an integer in 1..${columns}`];
  const variants = LIMITS.hints.variants;
  if (block.variant !== undefined && !isInt(block.variant, 0, variants - 1)) return ['block.variant', `variant must be an integer in 0..${variants - 1}`];
  return undefined;
}

function kindIssue(block: Record_): [string, string] | undefined {
  if (block.kind === 'image') return imageIssue(block) ?? captionIssue(block) ?? widthIssue(block);
  if (block.kind === 'text') return textIssue(block, LIMITS.text.maxChars, LIMITS.text.maxWordEm) ?? widthIssue(block);
  if (typeof block.kind === 'string' && block.kind in COMPOSITE_RULES) return compositeIssue(block, block.kind);
  const [lo, hi] = pair(LIMITS.heading.levels, 'limits heading.levels');
  if (!isInt(block.level, lo, hi)) return ['heading.level', `heading level must be an integer in ${lo}..${hi}`];
  return textIssue(block, LIMITS.heading.maxChars, LIMITS.heading.maxWordEm);
}

function blockIssue(block: unknown, index: number, seen: Set<string>): PageIssue | undefined {
  if (!isRecord(block)) return issue('block.shape', `block ${index} is not an object`);
  const id = typeof block.id === 'string' ? block.id : `#${index}`;
  if (typeof block.id !== 'string' || !ID.test(block.id)) return issue('block.id', `block ${index} has an id that does not match ${LIMITS.idPattern}`, id);
  if (seen.has(block.id)) return issue('block.id-unique', `block id "${id}" is used more than once`, id);
  seen.add(block.id);
  const fields = typeof block.kind === 'string' ? FIELDS[block.kind] : undefined;
  if (!fields) return issue('block.kind', `kind must be one of ${Object.keys(FIELDS).join(', ')}`, id);
  const extra = Object.keys(block).filter((k) => !fields.includes(k));
  if (extra.length > 0) return issue('block.shape', `unknown field ${extra.join(', ')}`, id);
  const found = kindIssue(block) ?? hintIssue(block);
  return found ? issue(found[0], found[1], id) : undefined;
}

/** Every rule of SPEC 2 the input breaks; empty when the page is valid. */
export function validatePage(input: unknown): PageIssue[] {
  if (!isRecord(input)) return [issue('page.shape', 'the page must be a JSON object')];
  const out = pageIssues(input);
  if (!Array.isArray(input.blocks) || out.some((i) => i.rule === 'page.blocks')) return out;
  const seen = new Set<string>();
  input.blocks.forEach((block, index) => {
    const found = blockIssue(block, index, seen);
    if (found) out.push(found);
  });
  return out;
}

function describe(issue: PageIssue): string {
  return `${issue.block === undefined ? 'page' : `block "${issue.block}"`}: ${issue.rule}: ${issue.message}`;
}

/** The page, typed, or a LayoutError (code layout.invalid-page) listing every issue. */
export function requireValidPage(input: unknown): LayoutPage {
  const issues = validatePage(input);
  if (issues.length > 0) {
    const shown = issues.slice(0, 10).map(describe).join('; ');
    const more = issues.length > 10 ? ` (and ${issues.length - 10} more)` : '';
    throw new LayoutError('layout.invalid-page', `invalid page: ${shown}${more}`, issues);
  }
  // Safe: validatePage has just checked every field the LayoutPage type describes.
  return input as LayoutPage;
}

/**
 * The page after replacing deleteCount blocks at index with `blocks`, or a LayoutError: layout.invalid-edit
 * for a range outside the page, layout.invalid-page when the new blocks or the result break SPEC 2. Only the
 * new blocks are validated in full; the rest of the page was valid already.
 */
export function requireValidSplice(page: LayoutPage, index: number, deleteCount: number, blocks: readonly unknown[]): LayoutPage {
  const n = page.blocks.length;
  if (!Number.isInteger(index) || !Number.isInteger(deleteCount) || index < 0 || deleteCount < 0 || index + deleteCount > n) {
    throw new LayoutError('layout.invalid-edit', `cannot replace ${deleteCount} blocks at index ${index} of a page of ${n}`);
  }
  const added = requireValidPage({ format: page.format, heuristic: page.heuristic, blocks }).blocks;
  const kept = new Set<string>();
  page.blocks.forEach((block, i) => { if (i < index || i >= index + deleteCount) kept.add(block.id); });
  const issues = added.filter((block) => kept.has(block.id))
    .map((block) => issue('block.id-unique', `block id "${block.id}" is used more than once`, block.id));
  const total = n - deleteCount + added.length;
  if (total > LIMITS.maxBlocks) issues.push(issue('page.blocks', `at most ${LIMITS.maxBlocks} blocks are allowed, got ${total}`));
  if (issues.length > 0) throw new LayoutError('layout.invalid-page', `invalid edit: ${issues.map((i) => i.message).join('; ')}`, issues);
  const next: Block[] = [...page.blocks.slice(0, index), ...added, ...page.blocks.slice(index + deleteCount)];
  return { ...page, blocks: next };
}
