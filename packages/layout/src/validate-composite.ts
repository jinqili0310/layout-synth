/** Input rules of the composite blocks (SPEC 2.4 and 2.5): each kind's fields, counts, lengths and widths. */
import { LIMITS, UNITS_PER_EM, pair } from './data';
import { widestTextUnits, widestWordAdvance } from './text';
import { formEntriesIssue } from './validate-form';

type Record_ = Record<string, unknown>;

type FieldRule =
  | { type: 'words'; chars: number; optional?: boolean }
  | { type: 'title'; chars: number }
  | { type: 'label'; optional?: boolean }
  | { type: 'enum'; values: readonly string[]; optional?: boolean }
  | { type: 'display' }
  | { type: 'words[]'; count: readonly number[]; chars: number; optional?: boolean }
  | { type: 'enum[]'; count: readonly number[]; values: readonly string[]; optional?: boolean }
  | { type: 'true'; optional: true }
  | { type: 'int'; range: readonly number[]; optional: true }
  | { type: 'label[]'; count: readonly number[]; optional?: boolean }
  | { type: 'style' }
  | { type: 'bars'; count: readonly number[] }
  | { type: 'entries'; count: readonly number[] };

const C = LIMITS.composite;
const K = C.kinds;
const words = (chars: number, optional = false): FieldRule => ({ type: 'words', chars, optional });
const labels = (count: readonly number[], optional = false): FieldRule => ({ type: 'label[]', count, optional });
const optionalLabel: FieldRule = { type: 'label', optional: true };

export const COMPOSITE_RULES: Readonly<Record<string, Readonly<Record<string, FieldRule>>>> = {
  list: { style: { type: 'style' }, items: { type: 'words[]', count: K.list.items, chars: K.list.itemChars } },
  quote: { text: words(K.quote.textChars), cite: words(K.quote.citeChars, true) },
  qa: { question: words(K.qa.questionChars), answer: words(K.qa.answerChars) },
  divider: {},
  buttons: { labels: labels(K.buttons.labels) },
  menu: { brand: { type: 'label' }, links: labels(K.menu.links), arrangement: { type: 'enum', values: K.menu.arrangements, optional: true }, logo: { type: 'int', range: K.menu.logo, optional: true } },
  card: { title: words(K.card.titleChars), text: words(K.card.textChars), icon: { type: 'enum', values: K.card.icons, optional: true } },
  number: { value: { type: 'display' }, label: words(K.number.labelChars) },
  price: {
    plan: words(K.price.planChars), amount: { type: 'display' }, period: words(K.price.periodChars, true),
    features: { type: 'words[]', count: K.price.features, chars: K.price.featureChars },
  },
  chart: { title: words(K.chart.titleChars), bars: { type: 'bars', count: K.chart.bars } },
  rating: { question: words(K.rating.questionChars) },
  steps: { title: words(K.steps.titleChars, true), steps: labels(K.steps.steps) },
  form: { title: words(K.form.titleChars), fields: { type: 'entries', count: K.form.fields }, submit: { type: 'label' } },
  footer: {
    brand: optionalLabel, text: words(K.footer.textChars), linksTitle: optionalLabel, links: labels(K.footer.links),
    helpTitle: optionalLabel, help: labels(K.footer.help, true), note: words(K.footer.noteChars, true),
    mark: { type: 'true', optional: true }, tagline: words(K.footer.taglineChars, true),
    contact: { type: 'words[]', count: K.footer.contact, chars: K.footer.contactChars, optional: true },
    social: { type: 'enum[]', count: K.footer.social, values: K.footer.socialKinds, optional: true },
    arrangement: { type: 'enum', values: K.footer.arrangements, optional: true },
  },
  banner: { items: labels(K.banner.items) },
  hero: { title: { type: 'title', chars: K.hero.titleChars }, text: words(K.hero.textChars, true), labels: labels(K.hero.labels) },
};

const WORDS = /^[\u0021-\u007E\u00A1-\u00AC\u00AE-\u00FF]+( [\u0021-\u007E\u00A1-\u00AC\u00AE-\u00FF]+)*$/;
const WORD = /^[\u0021-\u007E\u00A1-\u00AC\u00AE-\u00FF]+$/;
const [WORD_EM_N, WORD_EM_D] = pair(C.maxWordEm, 'limits composite.maxWordEm');
const [LABEL_EM_N, LABEL_EM_D] = pair(C.labelEm, 'limits composite.labelEm');
const [DISPLAY_EM_N, DISPLAY_EM_D] = pair(C.displayEm, 'limits composite.displayEm');
const [TITLE_EM_N, TITLE_EM_D] = pair(C.titleWordEm, 'limits composite.titleWordEm');

type Issue = [string, string];

function wordsIssue(name: string, value: unknown, chars: number): Issue | undefined {
  if (typeof value !== 'string' || !WORDS.test(value)) return ['text.words', `${name} must be words of supported characters separated by single spaces`];
  if (value.length > chars) return ['text.length', `${name} has ${value.length} characters, the limit is ${chars}`];
  const wide = value.split(' ').find((word) => widestWordAdvance(word) * WORD_EM_D > WORD_EM_N * UNITS_PER_EM);
  return wide === undefined ? undefined : ['text.word-width', `word "${wide.slice(0, 40)}" in ${name} is wider than ${WORD_EM_N}/${WORD_EM_D} em`];
}

/** A hero title (SPEC 2.4): words, each a title word (`2 * advance <= 13 U` in every font). */
function titleIssue(name: string, value: unknown, chars: number): Issue | undefined {
  const words_ = wordsIssue(name, value, chars);
  if (words_ || typeof value !== 'string') return words_;
  const wide = value.split(' ').find((word) => widestWordAdvance(word) * TITLE_EM_D > TITLE_EM_N * UNITS_PER_EM);
  return wide === undefined ? undefined : ['composite.title-width', `word "${wide.slice(0, 40)}" in ${name} is wider than ${TITLE_EM_N}/${TITLE_EM_D} em`];
}

function labelIssue(name: string, value: unknown): Issue | undefined {
  if (typeof value !== 'string' || !WORDS.test(value) || value.length > C.labelChars) return ['composite.label', `${name} must be words of at most ${C.labelChars} characters`];
  if (widestTextUnits(value) * LABEL_EM_D > LABEL_EM_N * UNITS_PER_EM) return ['composite.label-width', `${name} "${value}" is wider than ${LABEL_EM_N}/${LABEL_EM_D} em`];
  return undefined;
}

const wordsOf = (chars: number) => (name: string, value: unknown) => wordsIssue(name, value, chars);

function displayIssue(name: string, value: unknown): Issue | undefined {
  if (typeof value !== 'string' || !WORD.test(value) || value.length > C.displayChars) return ['composite.display', `${name} must be one word of at most ${C.displayChars} characters`];
  if (widestWordAdvance(value) * DISPLAY_EM_D > DISPLAY_EM_N * UNITS_PER_EM) return ['composite.display-width', `${name} "${value}" is wider than ${DISPLAY_EM_N}/${DISPLAY_EM_D} em`];
  return undefined;
}

function isRecord(value: unknown): value is Record_ {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function arrayIssue(name: string, value: unknown, count: readonly number[], check: (entry: unknown, i: number) => Issue | undefined): Issue | undefined {
  const [lo, hi] = pair(count, `limits ${name} count`);
  if (!Array.isArray(value) || value.length < lo || value.length > hi) return ['composite.count', `${name} must be a list of ${lo} to ${hi} entries`];
  for (const [i, entry] of value.entries()) {
    const found = check(entry, i);
    if (found) return found;
  }
  return undefined;
}

function barIssue(value: unknown, i: number): Issue | undefined {
  if (!isRecord(value)) return ['composite.bar', `bar ${i} must be an object`];
  const bar = value;
  if (Object.keys(bar).some((k) => k !== 'label' && k !== 'value')) return ['block.shape', `bar ${i} has an unknown field`];
  const v = bar.value;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > C.barValueMax) return ['composite.bar', `bar ${i} value must be an integer in 0..${C.barValueMax}`];
  return labelIssue(`bar ${i} label`, bar.label);
}

/** A list of distinct values of a fixed set (a footer's social entries). */
function enumsIssue(name: string, value: unknown, count: readonly number[], values: readonly string[]): Issue | undefined {
  const found = arrayIssue(name, value, count, (v, i) => (typeof v === 'string' && values.includes(v) ? undefined : ['composite.enum', `${name} ${i} must be one of ${values.join(', ')}`]));
  if (found || !Array.isArray(value)) return found;
  return new Set(value).size === value.length ? undefined : ['composite.repeat', `${name} names an entry twice`];
}

/** An integer in `[lo, hi]` (a menu's logo width). */
function intIssue(name: string, value: unknown, [lo = 0, hi = 0]: readonly number[]): Issue | undefined {
  return Number.isInteger(value) && Number(value) >= lo && Number(value) <= hi ? undefined : ['composite.range', `${name} must be an integer from ${lo} to ${hi}`];
}

function fieldIssue(name: string, rule: FieldRule, value: unknown): Issue | undefined {
  if ('optional' in rule && rule.optional && value === undefined) return undefined;
  switch (rule.type) {
    case 'words': return wordsIssue(name, value, rule.chars);
    case 'title': return titleIssue(name, value, rule.chars);
    case 'label': return labelIssue(name, value);
    case 'enum': return typeof value === 'string' && rule.values.includes(value) ? undefined : ['composite.enum', `${name} must be one of ${rule.values.join(', ')}`];
    case 'display': return displayIssue(name, value);
    case 'style': return value === 'bulleted' || value === 'numbered' ? undefined : ['composite.style', 'style must be "bulleted" or "numbered"'];
    case 'words[]': return arrayIssue(name, value, rule.count, (v, i) => wordsIssue(`${name} ${i}`, v, rule.chars));
    case 'label[]': return arrayIssue(name, value, rule.count, (v, i) => labelIssue(`${name} ${i}`, v));
    case 'bars': return arrayIssue(name, value, rule.count, barIssue);
    case 'entries': return arrayIssue(name, value, rule.count, () => undefined) ?? (Array.isArray(value) ? formEntriesIssue(value, labelIssue, wordsOf) : undefined);
    case 'enum[]': return enumsIssue(name, value, rule.count, rule.values);
    case 'true': return value === true ? undefined : ['composite.enum', `${name} must be true when it is set`];
    case 'int': return intIssue(name, value, rule.range);
  }
}

/** The first rule a composite block breaks, or undefined; its kind is a key of COMPOSITE_RULES. */
export function compositeIssue(block: Record_, kind: string): Issue | undefined {
  const rules = COMPOSITE_RULES[kind] ?? {};
  for (const [name, rule] of Object.entries(rules)) {
    const found = fieldIssue(name, rule, block[name]);
    if (found) return found;
  }
  return undefined;
}
