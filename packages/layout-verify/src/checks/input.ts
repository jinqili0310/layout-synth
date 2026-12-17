/** Input limits of SPEC 2.4 that a JSON Schema cannot express (and the numeric ones, again, from limits.json). */
import { DENSITIES, LIMITS, MAX_WIDTH, MIN_WIDTH, UNITS_PER_EM } from '../data';
import { widestAdvance } from '../text';
import type { Block, CompositeBlock, ImageBlock, Page, Violation } from '../types';
import { formProblem } from '../form/input';
import { isComposite } from './composite';
import { spacingProblems } from './spacing';

type Ratio = number[];

function limit(block: string | undefined, details: string): Violation {
  return { code: 'input.limit', ...(block === undefined ? {} : { block }), from: MIN_WIDTH, to: MAX_WIDTH, details };
}

/** num/den of a [num, den] pair; a missing term reads as 0, which fails every comparison below. */
function terms(ratio: Ratio): [number, number] {
  return [ratio[0] ?? 0, ratio[1] ?? 0];
}

function wordProblem(text: string, maxEm: Ratio): string | undefined {
  const [num, den] = terms(maxEm);
  for (const word of text.split(' ')) {
    const adv = widestAdvance(word);
    if (adv < 0) return `word "${word}" has a character the font data does not cover`;
    if (adv * den > num * UNITS_PER_EM) return `word "${word}" is wider than ${num}/${den} em`;
  }
  return undefined;
}

function imageProblem(block: ImageBlock): string | undefined {
  const { image } = LIMITS;
  const [an, ad] = terms(block.aspect);
  const t = block.cropTolerance ?? image.cropToleranceDefault;
  const [minN, minD] = terms(image.minAspect);
  const [maxN, maxD] = terms(image.maxAspect);
  const [sqN, sqD] = terms(image.minCroppedAspect);
  if (an < 1 || ad < 1 || an > image.aspectTermMax || ad > image.aspectTermMax) return `aspect terms must be 1..${image.aspectTermMax}`;
  if (an * minD < minN * ad) return `aspect ${an}:${ad} is narrower than ${minN}:${minD}`;
  if (an * maxD > maxN * ad) return `aspect ${an}:${ad} is wider than ${maxN}:${maxD}`;
  const [tLo, tHi] = terms(image.cropToleranceRange);
  if (t < tLo || t > tHi) return `crop tolerance ${t} is outside ${tLo}..${tHi}`;
  if (an * (100 + t) * sqD < 100 * ad * sqN) return `aspect ${an}:${ad} cannot be cropped to ${sqN}:${sqD} or wider within ${t}%`;
  return undefined;
}

/** SPEC 2.4: a caption is at most `captionChars` characters, each word at most `captionWordEm`. */
function captionProblem(block: ImageBlock): string | undefined {
  const { caption } = block;
  if (caption === undefined) return undefined;
  if (caption.length > LIMITS.image.captionChars) return `caption is longer than ${LIMITS.image.captionChars} characters`;
  const problem = wordProblem(caption, LIMITS.image.captionWordEm);
  return problem === undefined ? undefined : `caption: ${problem}`;
}

function widthProblem(block: Block): string | undefined {
  if (block.kind !== 'text' && block.kind !== 'image') return undefined;
  const { minWidthAtMost, maxWidthAtLeast } = LIMITS.boxWidth;
  if ((block.minWidth ?? 0) > minWidthAtMost) return `minWidth ${block.minWidth} is above ${minWidthAtMost}`;
  if (block.maxWidth !== undefined && block.maxWidth < maxWidthAtLeast) return `maxWidth ${block.maxWidth} is below ${maxWidthAtLeast}`;
  return undefined;
}

const NOT_TEXT: ReadonlySet<string> = new Set(['id', 'kind', 'style', 'beside', 'span', 'variant', 'icon', 'mark', 'social', 'arrangement', 'logo']);
const FOOTER = LIMITS.composite.kinds.footer;

/** SPEC 2.5 footer: a known arrangement, distinct known social entries, a mark only as `true` (the schema says so too). */
function footerProblem(block: CompositeBlock): string | undefined {
  if (block.kind !== 'footer') return undefined;
  const { arrangement, social = [], mark } = block;
  if (arrangement !== undefined && !FOOTER.arrangements.includes(arrangement)) return `arrangement ${String(arrangement)} is not one of ${FOOTER.arrangements.join(', ')}`;
  const unknown = social.find((entry) => !FOOTER.socialKinds.includes(entry));
  if (unknown !== undefined) return `social entry ${unknown} is not one of ${FOOTER.socialKinds.join(', ')}`;
  if (new Set(social).size !== social.length) return 'social names an entry twice';
  return mark === undefined || mark === true ? undefined : 'mark must be true when it is set';
}

const MENU = LIMITS.composite.kinds.menu;

/** SPEC 2.5 menu bar: a known arrangement when it has one, a logo of 3 to 12 half-ems when it has one. */
function menuProblem(block: CompositeBlock): string | undefined {
  if (block.kind !== 'menu') return undefined;
  const { arrangement, logo } = block;
  if (arrangement !== undefined && !MENU.arrangements.includes(arrangement)) return `arrangement ${String(arrangement)} is not one of ${MENU.arrangements.join(', ')}`;
  const [lo = 3, hi = 12] = MENU.logo;
  return logo === undefined || (Number.isInteger(logo) && logo >= lo && logo <= hi) ? undefined : `logo must be an integer from ${lo} to ${hi}`;
}

/** Words, labels and display words of a composite block (SPEC 2.4; counts and lengths are in the schema). */
function compositeProblem(block: CompositeBlock): string | undefined {
  const footer = footerProblem(block) ?? menuProblem(block);
  if (footer !== undefined) return footer;
  const { composite } = LIMITS;
  const [ln, ld] = terms(composite.labelEm);
  const [dn, dd] = terms(composite.displayEm);
  for (const [field, value] of Object.entries(block)) {
    if (NOT_TEXT.has(field)) continue;
    if (block.kind === 'form' && field === 'fields') continue;
    for (const [kind, text] of compositeTexts(tagOf(block.kind, field), value)) {
      const adv = widestAdvance(text);
      if (kind === 'words' || kind === 'title') {
        const problem = wordProblem(text, kind === 'title' ? composite.titleWordEm : composite.maxWordEm);
        if (problem !== undefined) return `${field}: ${problem}`;
      } else if (adv < 0) return `${field} "${text}" has a character the font data does not cover`;
      else if (kind === 'label' && adv * ld > ln * UNITS_PER_EM) return `${field} "${text}" is wider than ${ln}/${ld} em`;
      else if (kind === 'display' && adv * dd > dn * UNITS_PER_EM) return `${field} "${text}" is wider than ${dn}/${dd} em`;
    }
  }
  return block.kind === 'form' ? formProblem(block, (text) => labelProblem(text, ln, ld), (text) => wordProblem(text, composite.maxWordEm)) : undefined;
}

function labelProblem(text: string, num: number, den: number): string | undefined {
  const adv = widestAdvance(text);
  if (adv < 0) return `"${text}" has a character the font data does not cover`;
  return adv * den > num * UNITS_PER_EM ? `"${text}" is wider than ${num}/${den} em` : undefined;
}

type TextRule = 'words' | 'title' | 'label' | 'display';

const LABEL_FIELDS = new Set(['labels', 'brand', 'links', 'steps', 'fields', 'submit', 'help', 'linksTitle', 'helpTitle']);
const DISPLAY_FIELDS = new Set(['value', 'amount']);

/** The rule a composite field's strings follow (SPEC 2.5 kinds table). */
function tagOf(kind: string, field: string): TextRule {
  if (DISPLAY_FIELDS.has(field)) return 'display';
  if (kind === 'hero' && field === 'title') return 'title';
  return LABEL_FIELDS.has(field) || (kind === 'banner' && field === 'items') ? 'label' : 'words';
}

/** Each string a composite field holds, with its rule; bar labels are labels. */
function compositeTexts(tag: TextRule, value: unknown): [TextRule, string][] {
  if (typeof value === 'string') return [[tag, value]];
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): [TextRule, string][] => {
    if (typeof entry === 'string') return [[tag, entry]];
    if (typeof entry === 'object' && entry !== null && 'label' in entry && typeof entry.label === 'string') return [['label', entry.label]];
    return [];
  });
}

function variantProblem({ variant }: { variant?: number }): string | undefined {
  if (variant === undefined) return undefined;
  const { variants } = LIMITS.hints;
  return Number.isInteger(variant) && variant >= 0 && variant < variants ? undefined : `variant ${variant} is outside 0..${variants - 1}`;
}

/** SPEC 2.6: a preferred span is a whole number of twelfths; headings take no span; every block may take a variant. */
function hintProblem(block: Block): string | undefined {
  const variant = variantProblem(block);
  if (variant !== undefined || block.kind === 'heading' || block.span === undefined) return variant;
  const { spanColumns } = LIMITS.hints;
  return Number.isInteger(block.span) && block.span >= 1 && block.span <= spanColumns ? undefined : `span ${block.span} is outside 1..${spanColumns}`;
}

const COMPOSITIONS: readonly string[] = ['calm', 'lively', 'daring'];

/** SPEC 2.8: the schema says the same, and this does not trust it. */
function compositionProblem({ composition }: Page): string | undefined {
  if (composition === undefined || COMPOSITIONS.includes(composition)) return undefined;
  return `composition ${String(composition)} is not one of ${COMPOSITIONS.join(', ')}`;
}

/** SPEC 2.1: a density is tight, normal or roomy (the schema says so too; this does not trust it). */
function densityProblem(page: Page): string | undefined {
  const { density } = page;
  if (density === undefined || DENSITIES.includes(density)) return undefined;
  return `density ${String(density)} is not one of ${DENSITIES.join(', ')}`;
}

function blockProblem(block: Block): string | undefined {
  const hint = hintProblem(block);
  if (hint !== undefined) return hint;
  if (block.kind === 'image') return imageProblem(block) ?? captionProblem(block) ?? widthProblem(block);
  if (isComposite(block)) return compositeProblem(block);
  const rule = block.kind === 'text' ? LIMITS.text : LIMITS.heading;
  if (block.text.length > rule.maxChars) return `text is longer than ${rule.maxChars} characters`;
  const [minLevel, maxLevel] = terms(LIMITS.heading.levels);
  if (block.kind === 'heading' && (block.level < minLevel || block.level > maxLevel)) {
    return `heading level ${block.level} is not supported`;
  }
  return wordProblem(block.text, rule.maxWordEm) ?? widthProblem(block);
}

export function checkPageLimits(page: Page): Violation[] {
  const out: Violation[] = [];
  if (page.blocks.length > LIMITS.maxBlocks) out.push(limit(undefined, `more than ${LIMITS.maxBlocks} blocks`));
  for (const problem of [variantProblem(page), compositionProblem(page)]) {
    if (problem !== undefined) out.push(limit(undefined, problem));
  }
  const density = densityProblem(page);
  if (density !== undefined) out.push(limit(undefined, density));
  else for (const problem of spacingProblems(page)) out.push(limit(undefined, problem));
  const seen = new Set<string>();
  for (const block of page.blocks) {
    if (seen.has(block.id)) out.push(limit(block.id, `duplicate block id ${block.id}`));
    seen.add(block.id);
    const problem = blockProblem(block);
    if (problem !== undefined) out.push(limit(block.id, problem));
  }
  return out;
}
