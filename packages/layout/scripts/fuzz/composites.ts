/**
 * Seeded composite blocks (SPEC 2.5) across their input space: every kind, counts from the least to the most,
 * texts up to each field's character limit with words up to 8 em, labels up to 9 em and display words up to
 * 4.5 em, hero title words up to 6.5 em (the widest ones are built glyph by glyph), and bar values from 0 to the limit.
 */
import { LIMITS, UNITS_PER_EM } from '../../src/data';
import { widestTextUnits, widestWordAdvance, type Block, type FormCondition, type FormEntry, type FormField, type FormFieldType, type FormRule } from '../../src/index';

type Random = () => number;
const int = (next: Random, lo: number, hi: number): number => lo + Math.floor(next() * (hi - lo + 1));
const C = LIMITS.composite;
const K = C.kinds;

function pick<T>(next: Random, items: readonly T[]): T {
  const item = items[Math.floor(next() * items.length)];
  if (item === undefined) throw new Error('pick from an empty list');
  return item;
}

const COMMON = ['a', 'of', 'the', 'and', 'grid', 'neat', 'store', 'layout', 'merchant', 'storefront', 'Typography,', '¿qué?', 'ÆØÅ', '42', 'WWW', 'iii'];
const CHARS = [...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789WMm@&%éüßñ.,!?-$£'];

/** A random string of glyphs as wide as `limit` allows (a [num, den] em pair), or up to `chars` characters. */
function wide(next: Random, limit: readonly number[], chars: number, measure: (s: string) => number): string {
  const [num = 1, den = 1] = limit;
  let out = '';
  for (let i = 0; i < chars; i++) {
    const candidate = out + pick(next, CHARS);
    if (measure(candidate) * den > num * UNITS_PER_EM) break;
    out = candidate;
  }
  return out || 'a';
}

const word = (next: Random): string => (next() < 0.9 ? pick(next, COMMON) : wide(next, C.maxWordEm, int(next, 1, 30), widestWordAdvance));

function words(next: Random, maxChars: number, make: (next: Random) => string = word): string {
  const roll = next();
  const count = roll < 0.5 ? int(next, 1, 6) : roll < 0.9 ? int(next, 6, 40) : int(next, 40, 400);
  let out = make(next);
  for (let i = 1; i < count; i++) {
    const w = make(next);
    if (out.length + 1 + w.length > maxChars) break;
    out += ` ${w}`;
  }
  return out;
}

/** A hero title word: within the title's own em limit (SPEC 2.5), as it is set at twice the size. */
const titleWord = (next: Random): string => (next() < 0.9 ? pick(next, COMMON) : wide(next, C.titleWordEm, int(next, 1, 20), widestWordAdvance));

const LABELS = ['Home', 'About us', 'Prices', 'Get started', 'Contact', 'Send', 'Ok', 'Book a table'];

function label(next: Random): string {
  if (next() < 0.8) return pick(next, LABELS);
  return wide(next, C.labelEm, int(next, 1, C.labelChars), widestTextUnits);
}

const display = (next: Random): string => (next() < 0.7 ? pick(next, ['120', '99%', '$4.2M', '£12', '1,000']) : wide(next, C.displayEm, int(next, 1, C.displayChars), widestWordAdvance));

/** `lo` to `hi` entries; the first is always made, so non-empty lists type as tuples. */
function list<T>(next: Random, [lo = 0, hi = 0]: readonly number[], make: () => T): T[] {
  return Array.from({ length: int(next, lo, hi) }, make);
}

function some<T>(next: Random, range: readonly number[], make: () => T): [T, ...T[]] {
  const [lo = 1, hi = 1] = range;
  return [make(), ...list(next, [lo - 1, hi - 1], make)];
}

function maybe<K extends string>(next: Random, key: K, make: () => string): Partial<Record<K, string>> {
  return next() < 0.5 ? ({ [key]: make() } as Partial<Record<K, string>>) : {};
}

const F = K.form;
const TYPES: readonly FormFieldType[] = ['short', 'long', 'email', 'phone', 'number', 'date', 'radio', 'dropdown', 'checkboxes', 'yesno'];
const OPS: Record<string, readonly FormRule['op'][]> = {
  text: ['is', 'is-not', 'contains', 'answered', 'empty'],
  number: ['is', 'is-not', 'more-than', 'less-than', 'answered', 'empty'],
  choice: ['is', 'is-not', 'any-of', 'answered', 'empty'],
  checkboxes: ['contains', 'any-of', 'answered', 'empty'],
};

/** 2 to 8 options that differ once folded (SPEC 2.5, Forms). */
function options(next: Random): [string, string, ...string[]] {
  const seen = new Set<string>();
  const out: string[] = [];
  const want = int(next, F.options[0] ?? 2, F.options[1] ?? 8);
  for (let i = 0; out.length < want && i < 40; i++) {
    const o = i < 20 ? label(next) : `Choice ${i}`;
    if (!seen.has(o.trim().toLowerCase())) (seen.add(o.trim().toLowerCase()), out.push(o));
  }
  const [a = 'Yes', b = 'No', ...rest] = out.length >= 2 ? out : ['Yes', 'No'];
  return [a, b, ...rest];
}

const kindOf = (f: FormField) => (f.type === 'number' ? 'number' : f.type === 'checkboxes' ? 'checkboxes' : f.options || f.type === 'yesno' ? 'choice' : 'text');
const optionsOf = (f: FormField): readonly string[] => (f.type === 'yesno' ? ['Yes', 'No'] : f.options ?? []);

/** A rule on an earlier field, with an op and a value its type allows. */
function rule(next: Random, field: FormField): FormRule {
  const kind = kindOf(field);
  const op: FormRule['op'] = pick(next, OPS[kind] ?? OPS.text ?? []);
  if (op === 'answered' || op === 'empty') return { field: field.id, op };
  if (kind === 'number') return { field: field.id, op, value: next() < 0.1 ? pick(next, [-F.valueMax, F.valueMax]) : int(next, -5, 200) };
  if (kind === 'text') return { field: field.id, op, value: label(next) };
  const all = optionsOf(field);
  if (op !== 'any-of') return { field: field.id, op, value: pick(next, all) };
  const chosen = all.filter(() => next() < 0.5);
  const [first = pick(next, all), ...rest] = chosen;
  return { field: field.id, op, value: [first, ...rest] };
}

function condition(next: Random, earlier: readonly FormField[]): FormCondition | undefined {
  if (earlier.length === 0 || next() < 0.6) return undefined;
  const rules = some(next, [1, next() < 0.7 ? 1 : F.rules[1] ?? 4], () => rule(next, pick(next, earlier)));
  return next() < 0.5 ? { rules } : { match: pick(next, ['all', 'any'] as const), rules };
}

function field(next: Random, i: number, earlier: readonly FormField[]): FormField {
  const type = pick(next, TYPES);
  const choice = type === 'radio' || type === 'dropdown' || type === 'checkboxes';
  const when = condition(next, earlier);
  return {
    id: `f${i}`, type, label: label(next), ...(choice ? { options: options(next) } : {}), ...(next() < 0.3 ? { required: true } : {}),
    ...maybe(next, 'help', () => words(next, F.helpChars)), ...(!choice && type !== 'yesno' && next() < 0.3 ? { placeholder: label(next) } : {}),
    ...(when ? { when } : {}),
  };
}

/** A form's entries: fields of every type, sections that each own a field, and conditions on earlier fields only. */
function entries(next: Random): [FormEntry, ...FormEntry[]] {
  const count = int(next, F.fields[0] ?? 1, F.fields[1] ?? 16);
  const out: FormEntry[] = [];
  const earlier: FormField[] = [];
  for (let i = 0; i < count; i++) {
    const last = out.at(-1);
    const room = count - i >= 2 && typeof last === 'object' && !('section' in last);
    if (room && next() < 0.2) {
      const when = condition(next, earlier);
      out.push({ id: `s${i}`, section: words(next, F.sectionChars), ...(when ? { when } : {}) });
      continue;
    }
    const made = field(next, i, earlier);
    earlier.push(made);
    out.push(made);
  }
  const [first = field(next, 0, []), ...rest] = out;
  return [first, ...rest];
}

const bar = (next: Random) => ({ label: label(next), value: next() < 0.1 ? pick(next, [0, C.barValueMax]) : int(next, 0, 5000) });

export function randomComposite(next: Random, id: string): Block {
  const makers: (() => Block)[] = [
    () => ({ id, kind: 'list', style: next() < 0.5 ? 'bulleted' : 'numbered', items: some(next, K.list.items, () => words(next, K.list.itemChars)) }),
    () => ({ id, kind: 'quote', text: words(next, K.quote.textChars), ...maybe(next, 'cite', () => words(next, K.quote.citeChars)) }),
    () => ({ id, kind: 'qa', question: words(next, K.qa.questionChars), answer: words(next, K.qa.answerChars) }),
    () => ({ id, kind: 'divider' }),
    () => ({ id, kind: 'buttons', labels: some(next, K.buttons.labels, () => label(next)) }),
    () => ({ id, kind: 'menu', brand: label(next), links: list(next, K.menu.links, () => label(next)) }),
    () => ({ id, kind: 'card', title: words(next, K.card.titleChars), text: words(next, K.card.textChars) }),
    () => ({ id, kind: 'number', value: display(next), label: words(next, K.number.labelChars) }),
    () => ({
      id, kind: 'price', plan: words(next, K.price.planChars), amount: display(next), ...maybe(next, 'period', () => words(next, K.price.periodChars)),
      features: list(next, K.price.features, () => words(next, K.price.featureChars)),
    }),
    () => ({ id, kind: 'chart', title: words(next, K.chart.titleChars), bars: some(next, K.chart.bars, () => bar(next)) }),
    () => ({ id, kind: 'rating', question: words(next, K.rating.questionChars) }),
    () => ({ id, kind: 'steps', ...maybe(next, 'title', () => words(next, K.steps.titleChars)), steps: [label(next), ...some(next, K.steps.steps.map((n) => n - 1), () => label(next))] }),
    () => ({ id, kind: 'form', title: words(next, K.form.titleChars), fields: next() < 0.3 ? some(next, K.form.fields, () => label(next)) : entries(next), submit: label(next) }),
    () => ({ id, kind: 'footer', text: words(next, K.footer.textChars), links: list(next, K.footer.links, () => label(next)) }),
    () => ({ id, kind: 'banner', items: some(next, K.banner.items, () => label(next)) }),
    () => ({ id, kind: 'hero', title: words(next, K.hero.titleChars, titleWord), ...maybe(next, 'text', () => words(next, K.hero.textChars)), labels: list(next, K.hero.labels, () => label(next)) }),
  ];
  return pick(next, makers)();
}
