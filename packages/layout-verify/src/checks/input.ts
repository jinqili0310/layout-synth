/** Input limits of SPEC 2.4 that a JSON Schema cannot express (and the numeric ones, again, from limits.json). */
import { LIMITS, MAX_WIDTH, MIN_WIDTH, UNITS_PER_EM } from '../data';
import { wordAdvance } from '../text';
import type { Block, ImageBlock, Page, Violation } from '../types';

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
    const adv = wordAdvance(word);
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

function widthProblem(block: Block): string | undefined {
  if (block.kind === 'heading') return undefined;
  const { minWidthAtMost, maxWidthAtLeast } = LIMITS.boxWidth;
  if ((block.minWidth ?? 0) > minWidthAtMost) return `minWidth ${block.minWidth} is above ${minWidthAtMost}`;
  if (block.maxWidth !== undefined && block.maxWidth < maxWidthAtLeast) return `maxWidth ${block.maxWidth} is below ${maxWidthAtLeast}`;
  return undefined;
}

function blockProblem(block: Block): string | undefined {
  if (block.kind === 'image') return imageProblem(block) ?? widthProblem(block);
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
  const seen = new Set<string>();
  for (const block of page.blocks) {
    if (seen.has(block.id)) out.push(limit(block.id, `duplicate block id ${block.id}`));
    seen.add(block.id);
    const problem = blockProblem(block);
    if (problem !== undefined) out.push(limit(block.id, problem));
  }
  return out;
}
