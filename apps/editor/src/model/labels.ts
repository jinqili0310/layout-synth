/** How blocks are named in the builder: the palette's names, and the outline's "kind + label" entries. */
import type { DocBlock, NewBlockKind } from './doc';

export type AddKind = NewBlockKind | 'image';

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
    ],
  },
  {
    name: 'Pictures',
    items: [{ kind: 'image', label: 'Image', glyph: '▣', keywords: 'picture photo' }],
  },
];

/** The palette name of a block's kind. */
export function kindLabel(block: DocBlock): string {
  if (block.kind === 'text') return 'Text';
  if (block.kind === 'image') return 'Image';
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
  return clip(block.text);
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
