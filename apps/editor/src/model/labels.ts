/** How blocks are named in the builder: the palette's names, and the outline's "kind + label" entries. */
import type { CompositeKind } from '@layout-synth/layout';
import { compositeTexts } from './compositeDoc';
import type { DocBlock, NewBlockKind } from './doc';

/** What the palette adds: a text kind, an image, a list style, or another composite kind. */
export type AddKind = NewBlockKind | 'image' | 'bulleted' | 'numbered' | Exclude<CompositeKind, 'list'>;

export interface PaletteItem {
  kind: AddKind;
  label: string;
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
      { kind: 'text', label: 'Text', glyph: '¶', keywords: 'paragraph body' },
      { kind: 'h1', label: 'Title', glyph: 'H1', keywords: 'heading 1 h1' },
      { kind: 'h2', label: 'Heading', glyph: 'H2', keywords: 'heading 2 h2 section' },
      { kind: 'h3', label: 'Small heading', glyph: 'H3', keywords: 'heading 3 h3 subheading' },
      { kind: 'bulleted', label: 'Bulleted list', glyph: '•', keywords: 'list bullets unordered' },
      { kind: 'numbered', label: 'Numbered list', glyph: '1.', keywords: 'list numbers ordered steps' },
      { kind: 'quote', label: 'Quote', glyph: '“', keywords: 'quotation testimonial cite' },
      { kind: 'qa', label: 'Question and answer', glyph: '?', keywords: 'faq q&a question answer' },
      { kind: 'divider', label: 'Divider', glyph: '—', keywords: 'line rule separator' },
    ],
  },
  {
    name: 'Pictures',
    items: [
      { kind: 'image', label: 'Image', glyph: '▣', keywords: 'picture photo' },
      { kind: 'chart', label: 'Chart', glyph: '▥', keywords: 'bar graph data numbers' },
    ],
  },
  {
    name: 'Website',
    items: [
      { kind: 'menu', label: 'Menu bar', glyph: '☰', keywords: 'navigation nav links header' },
      { kind: 'card', label: 'Card', glyph: '▢', keywords: 'feature tile' },
      { kind: 'number', label: 'Big number', glyph: '#', keywords: 'statistic stat figure' },
      { kind: 'price', label: 'Price', glyph: '$', keywords: 'plan pricing cost' },
      { kind: 'buttons', label: 'Buttons', glyph: '▭', keywords: 'button call to action link' },
      { kind: 'banner', label: 'Moving banner', glyph: '⇄', keywords: 'marquee ticker announcement' },
      { kind: 'footer', label: 'Footer', glyph: '▁', keywords: 'bottom copyright links' },
      { kind: 'rating', label: 'Rating question', glyph: '★', keywords: 'stars feedback review question' },
      { kind: 'steps', label: 'Step-by-step form', glyph: '①', keywords: 'wizard steps form' },
      { kind: 'form', label: 'Form', glyph: '✉', keywords: 'contact fields input get in touch' },
    ],
  },
];

const COMPOSITE_LABELS: Readonly<Record<Exclude<CompositeKind, 'list'>, string>> = {
  quote: 'Quote', qa: 'Question and answer', divider: 'Divider', buttons: 'Buttons', menu: 'Menu bar', card: 'Card',
  number: 'Big number', price: 'Price', chart: 'Chart', rating: 'Question', steps: 'Step-by-step form', form: 'Form',
  footer: 'Footer', banner: 'Moving banner',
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
  if (block.kind === 'image') return clip(block.alt ?? '');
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
  return q === '' || item.label.toLowerCase().includes(q) || item.keywords.includes(q);
}

export function isAddKind(value: string): value is AddKind {
  return PALETTE.some((group) => group.items.some((item) => item.kind === value));
}
