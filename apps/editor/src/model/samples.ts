/**
 * Content to look at: a hand-written mixed page, and seeded random pages from the session 4 fuzz generator
 * (`@layout-synth/layout/fuzz`), so big pages can be tried without typing. Images are drawn as small inline SVGs,
 * so samples need no network.
 */
import type { Block, Heuristic } from '@layout-synth/layout';
import { HEURISTICS, randomBlock, randomMix, seededRandom, type BlockMix } from '@layout-synth/layout/fuzz';
import type { DocComposite } from './compositeDoc';
import type { DocBlock, EditorDoc } from './doc';

function hueOf(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h % 360;
}

/** A landscape-style picture with the given aspect, as a data URL well under SPEC's 2048-character src limit. */
export function placeholderImage(seed: string, [an, ad]: readonly [number, number]): string {
  const w = 480;
  const h = Math.max(1, Math.round((w * ad) / an));
  const a = hueOf(seed);
  const b = (a + 40) % 360;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>`
    + `<defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='hsl(${a},70%,82%)'/><stop offset='1' stop-color='hsl(${b},60%,62%)'/></linearGradient></defs>`
    + `<rect width='${w}' height='${h}' fill='url(#g)'/>`
    + `<circle cx='${Math.round(w * 0.72)}' cy='${Math.round(h * 0.32)}' r='${Math.round(Math.min(w, h) * 0.12)}' fill='hsl(${(a + 180) % 360},80%,92%)'/>`
    + `<path d='M0 ${Math.round(h * 0.78)} Q${Math.round(w * 0.3)} ${Math.round(h * 0.5)} ${Math.round(w * 0.55)} ${Math.round(h * 0.72)} T${w} ${Math.round(h * 0.62)} V${h} H0Z' fill='hsl(${b},35%,38%)' opacity='.75'/>`
    + '</svg>';
  return `data:image/svg+xml,${svg.replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}`;
}

function toDocBlock(block: Block): DocBlock {
  if (block.kind === 'heading') return { id: block.id, kind: 'heading', level: block.level === 1 ? 1 : block.level === 2 ? 2 : 3, text: block.text };
  if (block.kind === 'image') return { ...block, src: placeholderImage(block.id, block.aspect) };
  if (block.kind !== 'text') return block as DocComposite;
  return block;
}

export interface RandomOptions {
  seed: number;
  blocks: number;
  /** Defaults to a mix drawn by the generator. */
  mix?: BlockMix;
  /** Defaults to a heuristic drawn by the generator. */
  heuristic?: Heuristic;
}

export function randomDoc(id: string, options: RandomOptions): EditorDoc {
  const next = seededRandom(options.seed);
  const mix = options.mix ?? randomMix(next);
  const drawn = HEURISTICS[Math.floor(next() * HEURISTICS.length)] ?? { kind: 'golden' };
  const blocks = Array.from({ length: options.blocks }, (_, i) => toDocBlock(randomBlock(next, `r${options.seed}b${i}`, mix)));
  return { id, title: `Random page ${options.seed} (${options.blocks} blocks)`, heuristic: options.heuristic ?? drawn, blocks };
}

function picture(id: string, alt: string, aspect: [number, number], cropTolerance?: number): DocBlock {
  const block: DocBlock = { id, kind: 'image', src: placeholderImage(`${id}${alt}`, aspect), alt, aspect };
  return cropTolerance === undefined ? block : { ...block, cropTolerance };
}

function sampleBlocks(): DocBlock[] {
  return [
    { id: 's0', kind: 'heading', level: 1, text: 'A neat page without writing CSS' },
    { id: 's1', kind: 'text', text: 'Every block on this page is placed by the layout synthesizer. It picks the row breaks and the sizes by a minimum-cost search, the way a typesetter breaks a paragraph into lines, but for boxes.' },
    picture('s2', 'Hills at dusk', [16, 9]),
    { id: 's3', kind: 'text', text: 'Rows always fill their lane, every gap comes from one spacing scale, and every font size from one type scale. Drag the ruler at the top to see the same page at every width from a small phone to a wide monitor.' },
    { id: 's4', kind: 'heading', level: 2, text: 'Pictures and words side by side' },
    picture('s5', 'A square picture', [1, 1]),
    { id: 's6', kind: 'text', text: 'On a wide screen a short paragraph can sit next to a picture. On a phone each block takes the whole width, because there is not enough room for two.' },
    picture('s7', 'A portrait picture', [4, 5], 30),
    { id: 's8', kind: 'text', text: 'A portrait picture is cropped a little so that it is never taller than a phone held sideways. The crop tolerance says how much may be cut away.' },
    { id: 's9', kind: 'heading', level: 3, text: 'Try it' },
    { id: 's10', kind: 'text', text: 'Click any text on the page and type. Press Enter for a new block, Alt and an arrow key to move a block, or drag a block by its blue tab.' },
    picture('s11', 'A panorama', [3, 1]),
    { id: 's12', kind: 'text', text: 'Pick another heuristic in the Style tab: the golden ratio gives large headings and generous spacing, a minor third gives a quieter page.' },
  ];
}

export function sampleDoc(id: string): EditorDoc {
  return { id, title: 'Sample page', heuristic: { kind: 'golden' }, blocks: sampleBlocks() };
}

function websiteBlocks(): DocBlock[] {
  const parts: DocComposite[] = [
    { id: 'w0', kind: 'menu', brand: 'Corner Bakery', links: ['Home', 'Menu', 'Prices', 'Contact'] },
    { id: 'w3', kind: 'list', style: 'numbered', items: ['Order before noon', 'We bake it overnight', 'Pick it up at eight'] },
    { id: 'w4', kind: 'chart', title: 'Visitors this week', bars: [['Mon', 120], ['Tue', 180], ['Wed', 150], ['Thu', 210], ['Fri', 260], ['Sat', 320], ['Sun', 240]].map(([label, value]) => ({ label: String(label), value: Number(value) })) },
    { id: 'w5', kind: 'rating', question: 'How was it?' },
    { id: 'w6', kind: 'number', value: '120', label: 'Loaves baked every morning' },
    { id: 'w7', kind: 'card', title: 'Sourdough', text: 'Three days of slow rising for a crust that crackles.' },
    { id: 'w8', kind: 'price', plan: 'Bread club', amount: '$12', period: 'per week', features: ['Two loaves a week', 'Free delivery'] },
    { id: 'w9', kind: 'steps', steps: ['About you', 'What you need', 'Check and send'] },
    { id: 'w10', kind: 'form', title: 'Get in touch', fields: ['Name', 'Email', 'Message'], submit: 'Send' },
    { id: 'w11', kind: 'footer', text: '(c) 2026 Corner Bakery. Baked fresh daily.', links: ['Privacy', 'Terms', 'Contact'] },
  ];
  const [menu, ...rest] = parts;
  return [
    ...(menu ? [menu] : []),
    { id: 'w1', kind: 'heading', level: 1, text: 'Fresh bread, every morning' },
    { id: 'w2', kind: 'text', text: 'A small bakery on the corner. Order online, and your bread is waiting when you wake up.' },
    ...rest,
  ];
}

/** A small website with the composite blocks (menu bar, list, chart, rating, number, card, price, forms, footer). */
export function websiteDoc(id: string): EditorDoc {
  return { id, title: 'Website sample', heuristic: { kind: 'golden' }, blocks: websiteBlocks() };
}
