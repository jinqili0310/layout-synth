/** One block of every composite kind (SPEC 2.5) and seeded random composites, for tests. */
import type { Block } from '../src/index';
import { randomWords } from './random-page';

const LABELS = ['Home', 'About us', 'Prices', 'Get started', 'Contact', 'Read the full story', 'Ok', 'WWWWWWWWW'];

export function everyComposite(prefix = 'c'): Block[] {
  return [
    { id: `${prefix}-list`, kind: 'list', style: 'numbered', items: ['First thing', 'Second thing to do with a longer line of words in it'] },
    { id: `${prefix}-quote`, kind: 'quote', text: 'Good layout is invisible.', cite: 'A designer' },
    { id: `${prefix}-qa`, kind: 'qa', question: 'Can I change it later?', answer: 'Yes, every block can be edited, moved or removed.' },
    { id: `${prefix}-divider`, kind: 'divider' },
    { id: `${prefix}-buttons`, kind: 'buttons', labels: ['Get started', 'Learn more'] },
    { id: `${prefix}-menu`, kind: 'menu', brand: 'Acme', links: ['Home', 'About', 'Prices', 'Contact'] },
    { id: `${prefix}-card`, kind: 'card', title: 'Fast', text: 'Pages lay themselves out at every width.' },
    { id: `${prefix}-number`, kind: 'number', value: '120', label: 'What the number means' },
    { id: `${prefix}-price`, kind: 'price', plan: 'Pro', amount: '$12', period: 'per month', features: ['Unlimited pages', 'Custom domain'] },
    { id: `${prefix}-chart`, kind: 'chart', title: 'Visitors this week', bars: [{ label: 'Mon', value: 12 }, { label: 'Tue', value: 30 }, { label: 'Wed', value: 0 }] },
    { id: `${prefix}-rating`, kind: 'rating', question: 'How was it?' },
    { id: `${prefix}-steps`, kind: 'steps', title: 'Sign up', steps: ['About you', 'What you need', 'Check and send'] },
    { id: `${prefix}-form`, kind: 'form', title: 'Get in touch', fields: ['Name', 'Email', 'Message'], submit: 'Send' },
    { id: `${prefix}-footer`, kind: 'footer', text: 'Made with layout-synth.', links: ['Privacy', 'Terms'] },
    { id: `${prefix}-banner`, kind: 'banner', items: ['New', 'Free shipping', 'Open late'] },
  ];
}

function pick<T>(next: () => number, items: readonly T[]): T {
  const item = items[Math.floor(next() * items.length)];
  if (item === undefined) throw new Error('pick from an empty list');
  return item;
}

const upTo = <T>(next: () => number, count: number, make: () => T): T[] => Array.from({ length: Math.floor(next() * (count + 1)) }, make);
/** One or more entries (the schema's types are non-empty tuples), with up to `extra` more. */
const some = <T>(next: () => number, extra: number, make: () => T): [T, ...T[]] => [make(), ...upTo(next, extra, make)];

/** A random composite of a random kind; words come from randomWords, so they include the widest test words. */
export function randomComposite(next: () => number, id: string): Block {
  const words = (n: number) => randomWords(next, 1 + Math.floor(next() * n));
  const label = () => pick(next, LABELS);
  const kinds: (() => Block)[] = [
    () => ({ id, kind: 'list', style: next() < 0.5 ? 'bulleted' : 'numbered', items: some(next, 11, () => words(12)) }),
    () => ({ id, kind: 'quote', text: words(40), ...(next() < 0.5 ? { cite: words(4) } : {}) }),
    () => ({ id, kind: 'qa', question: words(10), answer: words(80) }),
    () => ({ id, kind: 'divider' }),
    () => ({ id, kind: 'buttons', labels: some(next, 2, label) }),
    () => ({ id, kind: 'menu', brand: pick(next, LABELS), links: upTo(next, 6, label) }),
    () => ({ id, kind: 'card', title: words(6), text: words(30) }),
    () => ({ id, kind: 'number', value: pick(next, ['120', '99%', '$4.2M', 'WWWW']), label: words(10) }),
    () => ({ id, kind: 'price', plan: words(3), amount: pick(next, ['$12', '£1,200']), ...(next() < 0.5 ? { period: 'per month' } : {}), features: upTo(next, 8, () => words(8)) }),
    () => ({ id, kind: 'chart', title: words(6), bars: some(next, 11, () => ({ label: label(), value: Math.floor(next() * 1000) })) }),
    () => ({ id, kind: 'rating', question: words(10) }),
    () => ({ id, kind: 'steps', ...(next() < 0.5 ? { title: words(5) } : {}), steps: [label(), ...some(next, 4, label)] }),
    () => ({ id, kind: 'form', title: words(5), fields: some(next, 7, label), submit: pick(next, LABELS) }),
    () => ({ id, kind: 'footer', text: words(30), links: upTo(next, 6, label) }),
    () => ({ id, kind: 'banner', items: some(next, 7, label) }),
  ];
  return pick(next, kinds)();
}
