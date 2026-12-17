/**
 * Button labels that are too long for one line (R51, docs/editor/buttons.md). A label is at most labelChars
 * characters and labelEm wide in every Look font (SPEC 2.5); the solver and the verifier refuse a block with one
 * that is not. A merchant hits that just by typing ("Join the coffee club"), so the editor lays the block out with a
 * shortened copy ("Join the coffee...") that keeps to the rule, and says so, while the document keeps what was typed.
 */
import limitsJson from '../../../../docs/layout/data/limits.json';
import fontMetrics from '../../../../docs/layout/data/font-metrics.json';
import { widestTextUnits } from '@layout-synth/layout';

const C = limitsJson.composite;
const [LABEL_N = 0, LABEL_D = 1] = C.labelEm;
const MORE = '...';

/** A label: at most labelChars characters and labelEm wide in every Look font, as the validator checks (SPEC 2.5). */
export function fitsLabel(text: string): boolean {
  return text.length <= C.labelChars && widestTextUnits(text) * LABEL_D <= LABEL_N * fontMetrics.unitsPerEm;
}

/** The longest start of `label` that fits with "..." after it: whole words when one fits, else characters. */
export function shortLabel(label: string): string {
  if (fitsLabel(label)) return label;
  const words = label.split(' ');
  for (let n = words.length - 1; n > 0; n--) {
    const short = `${words.slice(0, n).join(' ')}${MORE}`;
    if (fitsLabel(short)) return short;
  }
  for (let n = label.length - 1; n > 0; n--) {
    const short = `${label.slice(0, n).trimEnd()}${MORE}`;
    if (fitsLabel(short)) return short;
  }
  return MORE;
}

/** Why a typed label is shown shortened, or undefined when it fits (an empty one is another rule's business). */
export function labelTooLong(label: string, name: string): string | undefined {
  const text = label.trim();
  if (text === '' || fitsLabel(text)) return undefined;
  return `${name} "${text}" is too long for one line, so it shows as "${shortLabel(text)}". Shorten it to show it in full.`;
}
