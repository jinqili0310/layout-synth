/**
 * The layouts "Try another layout" offers for one section: the current one, each section style that suits its
 * blocks (styles.ts in the layout package), and the other cost profiles of the current arrangement (SPEC 2.6). Each
 * is the whole document as it would be after the pick, so picking is one edit. Styles are computed from the
 * section's order before the first style was picked, which the document keeps (`styles`), so going from one style
 * to another never depends on the one in between.
 */
import { applyStyle, stylesFor, type SectionStyle } from '@layout-synth/layout';
import type { DocBlock, EditorDoc, StyleChoice } from './doc';
import { setSectionVariant, VARIANTS } from './hints';
import { sectionKeys } from './sections';
import { arrangementOptions } from './siteArrangements';

export interface LayoutOption {
  /** 'current', 'style:<style>' or 'variant:<n>'. */
  key: string;
  style?: SectionStyle;
  variant?: number;
  /** The top's or the bottom's arrangement (siteArrangements.ts), named by `label`. */
  arrangement?: string;
  label?: string;
  /** The document after the pick; the current option's is the document itself. */
  doc: EditorDoc;
}

interface SectionPart {
  start: number;
  end: number;
  blocks: DocBlock[];
}

/** The section's blocks and where they are in the page (a section is one stretch of blocks, sections.ts). */
export function sectionPart(doc: EditorDoc, key: string): SectionPart {
  const keys = sectionKeys(doc.blocks);
  const start = doc.blocks.findIndex((b) => keys.get(b.id) === key);
  if (start < 0) return { start: 0, end: 0, blocks: [] };
  let end = start;
  while (end < doc.blocks.length && keys.get(doc.blocks[end]?.id ?? '') === key) end++;
  return { start, end, blocks: doc.blocks.slice(start, end) };
}

/** The section's blocks in the order kept from before its first style, when that order still has the same blocks. */
function baseBlocks(doc: EditorDoc, key: string, blocks: readonly DocBlock[]): DocBlock[] {
  const order = doc.styles?.[key]?.order;
  if (!order || order.length !== blocks.length) return [...blocks];
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const out = order.flatMap((id) => byId.get(id) ?? []);
  return new Set(order).size === blocks.length && out.length === blocks.length ? out : [...blocks];
}

const same = (a: readonly DocBlock[], b: readonly DocBlock[]): boolean => JSON.stringify(a) === JSON.stringify(b);

/** The section's style, when its blocks are still exactly what that style gave. */
export function currentStyle(doc: EditorDoc, key: string): SectionStyle | undefined {
  const choice = doc.styles?.[key];
  if (!choice) return undefined;
  const { blocks } = sectionPart(doc, key);
  const styled = applyStyle(choice.style, baseBlocks(doc, key, blocks));
  return styled && same(styled, blocks) ? choice.style : undefined;
}

function withSection(doc: EditorDoc, part: SectionPart, blocks: DocBlock[], key: string, choice: StyleChoice): EditorDoc {
  return { ...doc, blocks: [...doc.blocks.slice(0, part.start), ...blocks, ...doc.blocks.slice(part.end)], styles: { ...doc.styles, [key]: choice } };
}

/**
 * Every layout to offer for the section, the current one first, then its styles in a fixed order, then the other
 * cost profiles from the next one on (so the first of those is the old "Try another layout"). The same section
 * always gives the same list; options may still lay out alike, which the picker drops (optionLabels.ts). The top
 * and the bottom of every page offer their arrangements instead (siteArrangements.ts).
 */
export function layoutOptions(doc: EditorDoc, key: string): LayoutOption[] {
  const arrangements = arrangementOptions(doc, key);
  if (arrangements) return arrangements;
  const part = sectionPart(doc, key);
  const first = part.blocks[0];
  if (!first) return [];
  const options: LayoutOption[] = [{ key: 'current', doc }];
  const base = baseBlocks(doc, key, part.blocks);
  const order = base.map((b) => b.id);
  for (const style of stylesFor(base)) {
    const styled = applyStyle(style, base);
    if (styled) options.push({ key: `style:${style}`, style, doc: withSection(doc, part, styled, key, { style, order }) });
  }
  const ids = new Set(part.blocks.map((b) => b.id));
  const now = first.variant ?? doc.variant ?? 0;
  for (let k = 1; k < VARIANTS; k++) {
    const variant = (now + k) % VARIANTS;
    options.push({ key: `variant:${variant}`, variant, doc: setSectionVariant(doc, ids, variant) });
  }
  return options;
}
