/** How blocks are named in the builder: the palette's names, and the outline's "kind + label" entries. */
import type { CompositeKind } from '@layout-synth/layout';
import { compositeTexts } from './compositeDoc';
import type { DocBlock, NewBlockKind } from './doc';

/** What the palette adds: a text kind, an image, a list style, or another composite kind. */
export type AddKind = NewBlockKind | 'image' | 'bulleted' | 'numbered' | Exclude<CompositeKind, 'list'>;

export interface PaletteItem {
  kind: AddKind;
  label: string;
  /** What the block is for, in one plain line: shown in the Add palette, "Turn into…" and the Block tab. */
  description: string;
  /** Short glyph drawn in the palette tile. */
  glyph: string;
  /** Extra words the search box matches. */
  keywords: string;
}

export interface PaletteGroup {
  name: string;
  items: readonly PaletteItem[];
}

export const PALETTE: readonly PaletteGroup[] = [
  {
    name: 'Writing',
    items: [
      { kind: 'text', label: 'Text', description: 'A paragraph of writing', glyph: '¶', keywords: 'paragraph body' },
      { kind: 'h1', label: 'Title', description: 'The main title at the top of the page', glyph: 'H1', keywords: 'heading 1 h1' },
      { kind: 'h2', label: 'Heading', description: 'Starts a new section of the page', glyph: 'H2', keywords: 'heading 2 h2 section' },
      { kind: 'h3', label: 'Small heading', description: 'Names a part of a section', glyph: 'H3', keywords: 'heading 3 h3 subheading' },
      { kind: 'bulleted', label: 'Bulleted list', description: 'Points in no particular order', glyph: '•', keywords: 'list bullets unordered' },
      { kind: 'numbered', label: 'Numbered list', description: 'Points or steps in order', glyph: '1.', keywords: 'list numbers ordered steps' },
      { kind: 'quote', label: 'Quote', description: 'Words someone said, with their name', glyph: '“', keywords: 'quotation testimonial cite' },
      { kind: 'qa', label: 'Question and answer', description: 'A common question with its answer', glyph: '?', keywords: 'faq q&a question answer' },
      { kind: 'divider', label: 'Divider', description: 'A thin line between parts of the page', glyph: '—', keywords: 'line rule separator' },
    ],
  },
  {
    name: 'Pictures',
    items: [
      { kind: 'image', label: 'Image', description: 'A photo or picture', glyph: '▣', keywords: 'picture photo' },
      { kind: 'chart', label: 'Chart', description: 'Bars that compare a few numbers', glyph: '▥', keywords: 'bar graph data numbers' },
    ],
  },
  {
    name: 'Website',
    items: [
      { kind: 'menu', label: 'Menu bar', description: 'Your name and links along the top', glyph: '☰', keywords: 'navigation nav links header' },
      { kind: 'hero', label: 'Hero', description: 'A big title with a line of text and buttons', glyph: '✦', keywords: 'banner intro headline top cover' },
      { kind: 'card', label: 'Card', description: 'A titled box for one feature or service', glyph: '▢', keywords: 'feature tile' },
      { kind: 'number', label: 'Big number', description: 'One figure worth showing off', glyph: '#', keywords: 'statistic stat figure' },
      { kind: 'price', label: 'Price', description: 'A plan, its price and what it includes', glyph: '$', keywords: 'plan pricing cost' },
      { kind: 'buttons', label: 'Buttons', description: 'Up to three links that look like buttons', glyph: '▭', keywords: 'button call to action link' },
      { kind: 'banner', label: 'Moving banner', description: 'Short messages that scroll across', glyph: '⇄', keywords: 'marquee ticker announcement' },
      { kind: 'footer', label: 'Footer', description: 'Small print and links at the bottom', glyph: '▁', keywords: 'bottom copyright links' },
      { kind: 'rating', label: 'Rating question', description: 'Asks visitors to give stars', glyph: '★', keywords: 'stars feedback review question' },
      { kind: 'steps', label: 'Step-by-step form', description: 'A form split into a few steps', glyph: '①', keywords: 'wizard steps form' },
      { kind: 'form', label: 'Form', description: 'Fields visitors fill in to reach you', glyph: '✉', keywords: 'contact fields input get in touch' },
    ],
  },
];

const COMPOSITE_LABELS: Readonly<Record<Exclude<CompositeKind, 'list'>, string>> = {
  quote: 'Quote', qa: 'Question and answer', divider: 'Divider', buttons: 'Buttons', menu: 'Menu bar', card: 'Card',
  number: 'Big number', price: 'Price', chart: 'Chart', rating: 'Question', steps: 'Step-by-step form', form: 'Form',
  footer: 'Footer', banner: 'Moving banner', hero: 'Hero',
};

/** The palette name of a block's kind. */
export function kindLabel(block: DocBlock): string {
  if (block.kind === 'text') return 'Text';
  if (block.kind === 'image') return 'Image';
  if (block.kind === 'list') return block.style === 'numbered' ? 'Numbered list' : 'Bulleted list';
  if (block.kind !== 'heading') return COMPOSITE_LABELS[block.kind];
  return block.level === 1 ? 'Title' : block.level === 2 ? 'Heading' : 'Small heading';
}

const LABEL_CHARS = 28;

function clip(text: string): string {
  const one = text.replace(/\s+/g, ' ').trim();
  return one.length > LABEL_CHARS ? `${one.slice(0, LABEL_CHARS - 1)}…` : one;
}

/** What the block says, shortened for a one-line list entry; empty when it says nothing yet. */
export function contentLabel(block: DocBlock): string {
  if (block.kind === 'image') return clip(block.alt || block.caption || '');
  if (block.kind === 'text' || block.kind === 'heading') return clip(block.text);
  return clip(compositeTexts(block).find((text) => text.trim() !== '') ?? '');
}

/** `Kind "label"`, as the outline and the "Next block" hint show a block. */
export function blockName(block: DocBlock): string {
  const label = contentLabel(block);
  return label === '' ? kindLabel(block) : `${kindLabel(block)} "${label}"`;
}

export function matchesSearch(item: PaletteItem, query: string): boolean {
  const q = query.trim().toLowerCase();
  return q === '' || item.label.toLowerCase().includes(q) || item.keywords.includes(q) || item.description.toLowerCase().includes(q);
}

export function isAddKind(value: string): value is AddKind {
  return PALETTE.some((group) => group.items.some((item) => item.kind === value));
}

/** The palette entry of a kind. */
export function paletteItem(kind: AddKind): PaletteItem | undefined {
  return PALETTE.flatMap((group) => group.items).find((item) => item.kind === kind);
}
