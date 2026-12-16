/**
 * One builder per kind the palette adds: what a new block of that kind is (`blockOfKind`), and how it is built
 * from another block's content (`buildFrom`). Each field takes the role that suits it, within its character
 * limit (docs/layout/data/limits.json); a field nothing suits keeps the kind's default, or stays empty when it
 * is optional.
 */
import limitsJson from '../../../../docs/layout/data/limits.json';
import fontMetrics from '../../../../docs/layout/data/font-metrics.json';
import { widestTextUnits, widestWordAdvance, type CompositeKind } from '@layout-synth/layout';
import { defaultComposite, type DocComposite } from './compositeDoc';
import type { Fits, Picker } from './convertPick';
import { emptyBlock, type DocBlock } from './doc';
import { entryLabel } from './formLogic';
import type { AddKind } from './labels';
import { placeholderImage } from './samples';

const C = limitsJson.composite;
const K = C.kinds;
const UNITS = fontMetrics.unitsPerEm;
const ALT_CHARS = 500;

const pair = ([a = 0, b = 0]: readonly number[]): [number, number] => [a, b];
const chars = (n: number): Fits => (text) => text.length <= n;
const [LABEL_N, LABEL_D] = pair(C.labelEm);
const [DISPLAY_N, DISPLAY_D] = pair(C.displayEm);
/** A label: at most labelChars characters and labelEm wide in every Look font, as the validator checks (SPEC 2.5). */
export const fitsLabel: Fits = (text) => text.length <= C.labelChars && widestTextUnits(text) * LABEL_D <= LABEL_N * UNITS;
/** A big value: one word of at most displayChars characters and displayEm wide in every Look font. */
const DISPLAY: Fits = (text) => {
  const units = widestWordAdvance(text);
  return !text.includes(' ') && text.length <= C.displayChars && units >= 0 && units * DISPLAY_D <= DISPLAY_N * UNITS;
};
const HEADING = chars(limitsJson.heading.maxChars);
const [TITLE_N, TITLE_D] = pair(C.titleWordEm);
/** A hero title: within titleChars, every word at most titleWordEm wide at the title's size in every font. */
const HERO_TITLE: Fits = (text) => text.length <= K.hero.titleChars && text.split(' ').every((word) => {
  const units = widestWordAdvance(word);
  return units >= 0 && units * TITLE_D <= TITLE_N * UNITS;
});

type Of<C extends CompositeKind> = Extract<DocComposite, { kind: C }>;

function defaults<C extends CompositeKind>(id: string, kind: C): Of<C> {
  return defaultComposite(id, kind) as Of<C>;
}

/** A new block of a palette kind: empty text, no picture yet, or a composite's sample content. */
export function blockOfKind(id: string, kind: AddKind): DocBlock {
  if (kind === 'image') return { id, kind: 'image', src: placeholderImage(id), aspect: [16, 9] };
  if (kind === 'text' || kind === 'h1' || kind === 'h2' || kind === 'h3') return emptyBlock(id, kind);
  if (kind === 'bulleted' || kind === 'numbered') return defaultComposite(id, 'list', kind);
  return defaultComposite(id, kind);
}

type Build = (p: Picker, id: string) => DocBlock;

const heading = (level: 1 | 2 | 3): Build => (p, id) => ({
  id, kind: 'heading', level, text: p.take(['title', 'body', 'note'], HEADING) ?? p.lines([1, 1], HEADING, [''])[0] ?? '',
});

const list = (style: 'bulleted' | 'numbered'): Build => (p, id) => {
  const d = defaultComposite(id, 'list', style) as Of<'list'>;
  return { id, kind: 'list', style, items: p.lines(pair(K.list.items), chars(K.list.itemChars), d.items) };
};

const quote: Build = (p, id) => {
  const d = defaults(id, 'quote');
  const text = p.take(['body', 'title'], chars(K.quote.textChars)) ?? p.joined(K.quote.textChars) ?? d.text;
  return { id, kind: 'quote', text, cite: p.take(['note', 'title'], chars(K.quote.citeChars)) ?? '' };
};

const qa: Build = (p, id) => {
  const d = defaults(id, 'qa');
  const question = p.take(['title', 'note'], chars(K.qa.questionChars)) ?? d.question;
  return { id, kind: 'qa', question, answer: p.take(['body'], chars(K.qa.answerChars)) ?? p.joined(K.qa.answerChars) ?? d.answer };
};

const card: Build = (p, id) => {
  const d = defaults(id, 'card');
  const title = p.take(['title', 'note'], chars(K.card.titleChars)) ?? d.title;
  return { id, kind: 'card', title, text: p.take(['body'], chars(K.card.textChars)) ?? p.joined(K.card.textChars) ?? d.text };
};

const numberBlock: Build = (p, id) => {
  const d = defaults(id, 'number');
  const value = p.take(['title'], DISPLAY) ?? d.value;
  const label = p.take(['body', 'title', 'note'], chars(K.number.labelChars)) ?? p.joined(K.number.labelChars) ?? d.label;
  return { id, kind: 'number', value, label };
};

const price: Build = (p, id) => {
  const d = defaults(id, 'price');
  const plan = p.take(['title', 'note'], chars(K.price.planChars)) ?? d.plan;
  return { ...d, plan, features: p.lines(pair(K.price.features), chars(K.price.featureChars), d.features) };
};

const chart: Build = (p, id) => {
  const d = defaults(id, 'chart');
  const title = p.take(['title', 'note', 'body'], chars(K.chart.titleChars)) ?? d.title;
  const labels = p.lines(pair(K.chart.bars), fitsLabel, d.bars.map((bar) => bar.label));
  return { id, kind: 'chart', title, bars: labels.map((label, i) => ({ label, value: d.bars[i % d.bars.length]?.value ?? 100 })) };
};

const steps: Build = (p, id) => {
  const d = defaults(id, 'steps');
  const title = p.take(['title', 'note'], chars(K.steps.titleChars));
  const entries = p.lines(pair(K.steps.steps), fitsLabel, d.steps);
  return title === undefined ? { id, kind: 'steps', steps: entries } : { id, kind: 'steps', title, steps: entries };
};

const form: Build = (p, id) => {
  const d = defaults(id, 'form');
  const title = p.take(['title', 'note'], chars(K.form.titleChars)) ?? d.title;
  return { ...d, title, fields: p.lines(pair(K.form.fields), fitsLabel, d.fields.map(entryLabel)) };
};

const hero: Build = (p, id) => {
  const d = defaults(id, 'hero');
  const title = p.take(['title', 'note'], HERO_TITLE) ?? d.title;
  const text = p.take(['body'], chars(K.hero.textChars));
  const labels = p.lines(pair(K.hero.labels), fitsLabel, d.labels);
  return text === undefined ? { id, kind: 'hero', title, labels } : { id, kind: 'hero', title, text, labels };
};

const BUILDERS: Readonly<Record<AddKind, Build>> = {
  text: (p, id) => ({ id, kind: 'text', text: p.everything() }),
  h1: heading(1),
  h2: heading(2),
  h3: heading(3),
  image: (p, id) => {
    const alt = p.take(['body', 'title', 'note'], chars(ALT_CHARS));
    return alt === undefined ? { id, kind: 'image', src: placeholderImage(id), aspect: [16, 9] } : { id, kind: 'image', src: placeholderImage(id), aspect: [16, 9], alt };
  },
  bulleted: list('bulleted'),
  numbered: list('numbered'),
  quote,
  qa,
  divider: (_p, id) => ({ id, kind: 'divider' }),
  buttons: (p, id) => ({ id, kind: 'buttons', labels: p.lines(pair(K.buttons.labels), fitsLabel, defaults(id, 'buttons').labels) }),
  menu: (p, id) => {
    const d = defaults(id, 'menu');
    const brand = p.take(['title', 'note', 'body'], fitsLabel) ?? d.brand;
    return { id, kind: 'menu', brand, links: p.lines(pair(K.menu.links), fitsLabel, d.links) };
  },
  card,
  hero,
  number: numberBlock,
  price,
  chart,
  rating: (p, id) => ({ id, kind: 'rating', question: p.take(['title', 'body', 'note'], chars(K.rating.questionChars)) ?? defaults(id, 'rating').question }),
  steps,
  form,
  footer: (p, id) => {
    const d = defaults(id, 'footer');
    const text = p.take(['body', 'note', 'title'], chars(K.footer.textChars)) ?? d.text;
    return { id, kind: 'footer', text, links: p.lines(pair(K.footer.links), fitsLabel, d.links) };
  },
  banner: (p, id) => ({ id, kind: 'banner', items: p.lines(pair(K.banner.items), fitsLabel, defaults(id, 'banner').items) }),
};

export function buildFrom(p: Picker, id: string, kind: AddKind): DocBlock {
  return BUILDERS[kind](p, id);
}
