/**
 * Composite blocks (SPEC 2.5) as the editor keeps them: the solver's shape, but with plain arrays and any
 * strings, so a list can be empty or a field half typed. `compositeCandidate` turns one into a layout block:
 * every text normalised, empty list entries dropped and empty optional fields left out.
 */
import { COMPOSITE_KINDS, type Block, type CompositeBlock, type CompositeKind } from '@layout-synth/layout';
import type { ButtonLink } from './buttonLinks';
import { formCandidateEntries, formTexts, isDocFormEntries } from './formDoc';
import { normalizeText } from './normalize';

type Loose<T> = T extends readonly (infer E)[] ? Loose<E>[] : T extends object ? { [K in keyof T]: Loose<T[K]> } : T;

/** Buttons may keep the link each one was given (buttonLinks.ts); the solver never sees it. */
type WithTargets<T> = T extends { kind: 'buttons' | 'hero' } ? T & { targets?: (ButtonLink | null)[] } : T;

export type DocComposite = WithTargets<Loose<CompositeBlock>>;

/** Fields of a doc block that are not the layout block's (the solver's validator would refuse them). */
const EDITOR_ONLY = new Set(['targets']);

const WEEK: [string, number][] = [['Mon', 120], ['Tue', 180], ['Wed', 150], ['Thu', 210], ['Fri', 260], ['Sat', 320], ['Sun', 240]];

/** What a new block of each kind says, so it shows something worth looking at straight away. */
export function defaultComposite(id: string, kind: CompositeKind, style: 'bulleted' | 'numbered' = 'bulleted'): DocComposite {
  switch (kind) {
    case 'list': return style === 'numbered'
      ? { id, kind, style, items: ['Choose a plan', 'Tell us about your shop', 'Start selling'] }
      : { id, kind, style, items: ['Fresh every morning', 'Delivered to your door', 'Free returns'] };
    case 'quote': return { id, kind, text: 'Setting up took ten minutes, and the page looks right on every phone.', cite: 'A happy customer' };
    case 'qa': return { id, kind, question: 'How long does delivery take?', answer: 'Most orders arrive within three working days.' };
    case 'divider': return { id, kind };
    case 'buttons': return { id, kind, labels: ['Get started', 'Learn more'] };
    case 'menu': return { id, kind, brand: 'My shop', links: ['Home', 'About', 'Prices', 'Contact'] };
    case 'card': return { id, kind, title: 'Title', text: 'One sentence about this.' };
    case 'number': return { id, kind, value: '120', label: 'What the number means' };
    case 'price': return { id, kind, plan: 'Basic', amount: '$12', period: 'per month', features: ['Up to 100 products', 'Email support'] };
    case 'chart': return { id, kind, title: 'Visitors this week', bars: WEEK.map(([label, value]) => ({ label, value })) };
    case 'rating': return { id, kind, question: 'How was it?' };
    case 'steps': return { id, kind, steps: ['About you', 'What you need', 'Check and send'] };
    case 'form': return { id, kind, title: 'Get in touch', fields: ['Name', 'Email', 'Message'], submit: 'Send' };
    case 'footer': return { id, kind, text: 'Where to find us and when we are open.', links: ['Shop', 'About'], help: ['FAQ', 'Contact'], note: '\u00A9 2026 My shop' };
    case 'banner': return { id, kind, items: ['Free delivery', 'New every week', 'Open seven days'] };
    case 'hero': return { id, kind, title: 'Made for this morning', text: 'One clear sentence about what you sell and why it is good.', labels: ['Shop now', 'Our story'] };
  }
}

export function isCompositeKind(kind: unknown): kind is CompositeKind {
  return typeof kind === 'string' && (COMPOSITE_KINDS as readonly string[]).includes(kind);
}

/** Every text the block holds, in field order (bar values are not text). */
export function compositeTexts(block: DocComposite): string[] {
  const out: string[] = [];
  if (block.kind === 'form') return [block.title, ...formTexts(block.fields), block.submit];
  const walk = (value: unknown, key: string): void => {
    if (key === 'id' || key === 'kind' || key === 'style' || key === 'value' || key === 'icon' || EDITOR_ONLY.has(key)) return;
    if (typeof value === 'string') out.push(value);
    else if (Array.isArray(value)) value.forEach((entry) => walk(entry, ''));
    else if (typeof value === 'object' && value !== null) Object.entries(value).forEach(([k, v]) => walk(v, k));
  };
  Object.entries(block).forEach(([k, v]) => walk(v, k));
  return out;
}

const OPTIONAL: Readonly<Record<string, readonly string[]>> = {
  quote: ['cite'], price: ['period'], steps: ['title'], hero: ['text'], card: ['icon'], footer: ['brand', 'linksTitle', 'helpTitle', 'note'],
};

/** Lists added after blocks were first stored: a stored block may lack them. */
const OPTIONAL_LISTS: readonly string[] = ['help'];

function normalizeField(value: unknown): unknown {
  if (typeof value === 'string') return normalizeText(value);
  if (!Array.isArray(value)) return value;
  return value
    .map((entry: unknown) => (typeof entry === 'object' && entry !== null ? { ...entry, label: normalizeText(String((entry as { label?: unknown }).label ?? '')) } : normalizeField(entry)))
    .filter((entry) => (typeof entry === 'string' ? entry !== '' : (entry as { label: string }).label !== ''));
}

/** The layout block of a composite (to be checked by the solver's validator). */
export function compositeCandidate(block: DocComposite): Block {
  const out: Record<string, unknown> = {};
  const optional = OPTIONAL[block.kind] ?? [];
  for (const [key, value] of Object.entries(block)) {
    if (EDITOR_ONLY.has(key)) continue;
    const form = block.kind === 'form' && key === 'fields' && Array.isArray(value);
    const normal = key === 'id' || key === 'kind' || key === 'style' || key === 'icon' ? value : form ? formCandidateEntries(value) : normalizeField(value);
    if (optional.includes(key) && normal === '') continue;
    out[key] = normal;
  }
  return out as unknown as Block;
}

/** True when the block has no text at all yet (a divider always has none and is never empty). */
export function isEmptyComposite(block: DocComposite): boolean {
  if (block.kind === 'divider') return false;
  return compositeTexts(block).every((text) => normalizeText(text) === '');
}

function sameShape(value: unknown, sample: unknown): boolean {
  if (typeof sample === 'string' || typeof sample === 'number') return typeof value === typeof sample;
  if (Array.isArray(sample)) return Array.isArray(value) && value.every((entry) => sameShape(entry, sample[0]));
  if (typeof sample !== 'object' || sample === null || typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return Object.entries(sample).every(([key, field]) => sameShape(record[key], field));
}

/** True when a stored value has a composite's shape: every field of its kind with the right type (texts may be empty). */
export function isDocComposite(value: Record<string, unknown>): value is DocComposite & Record<string, unknown> {
  if (typeof value.id !== 'string' || !isCompositeKind(value.kind)) return false;
  const sample = defaultComposite(value.id, value.kind) as unknown as Record<string, unknown>;
  const optional = OPTIONAL[value.kind] ?? [];
  if (value.kind === 'list' && value.style !== 'bulleted' && value.style !== 'numbered') return false;
  if (value.kind === 'form' && !isDocFormEntries(value.fields)) return false;
  const missing = (key: string): boolean => (optional.includes(key) || OPTIONAL_LISTS.includes(key)) && value[key] === undefined;
  return Object.entries(sample).every(([key, field]) => (value.kind === 'form' && key === 'fields') || missing(key) || sameShape(value[key], field))
    && optional.every((key) => value[key] === undefined || typeof value[key] === 'string');
}
