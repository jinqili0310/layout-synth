/**
 * The footer's parts by arrangement (SPEC 2.5 "Footer arrangements"): columns, centred or one row. composite.ts
 * passes its part builders in, so the parts are measured in the page's body font like every other kind's.
 */
import { UNITS_PER_EM } from './fonts';
import type { Part } from './composite';
import type { Block } from './types.generated';

type Footer = Extract<Block, { kind: 'footer' }>;

export interface FooterBuilders {
  lines(role: string, text: string, inset: number): Part;
  optional(role: string, text: string | undefined, inset: number): Part[];
  chips(role: string, labels: readonly string[], pad: number): Part;
}

/** An icon's unit: 1.5 em, `L` in every tier (SPEC 2.5 `chips(X, 0, K)`). */
export const ICON_UNITS = (3 * UNITS_PER_EM) / 2;
/** How much wider a brand's chip is with its mark in front: the mark's 1.5 em and half an em of gap. */
export const MARK_UNITS = 2 * UNITS_PER_EM;

const space = (role: string, lines: number): Part => ({ kind: 'space', role, lines });

/** `chips(X, 0, K)`: the labels, then one icon unit per social entry; the brand's unit widened by its mark. */
function rowChips(role: string, labels: readonly string[], social: readonly string[], markFirst: boolean, b: FooterBuilders): Part {
  const text = b.chips(role, labels, 0);
  const units = text.kind === 'chips' ? Array.from(text.units) : [];
  if (markFirst && units.length > 0) units[0] = (units[0] ?? 0) + MARK_UNITS;
  return { kind: 'chips', role, labels: [...labels, ...social], units: Int32Array.from([...units, ...social.map(() => ICON_UNITS)]), pad: 0 };
}

/** A link column: its title, then one line per link; empty when it has no links. */
function linkColumn(role: string, title: string | undefined, links: readonly string[], b: FooterBuilders): Part[] {
  if (links.length === 0) return [];
  return [...b.optional(`${role}-title`, title, 0), ...links.map((link, i) => b.lines(`${role}-${i}`, link, 0))];
}

/** `T`: the tagline, the text and the contact lines. */
function info(block: Footer, b: FooterBuilders): Part[] {
  return [...b.optional('tagline', block.tagline, 0), b.lines('text', block.text, 0), ...(block.contact ?? []).map((line, i) => b.lines(`contact-${i}`, line, 0))];
}

/** `I`: a line of space, then the social icons; nothing without any. */
function icons(block: Footer, b: FooterBuilders): Part[] {
  const social = block.social ?? [];
  return social.length === 0 ? [] : [space('social-gap', 1), rowChips('social', [], social, false, b)];
}

/** `N`: the divider's line, then the note; nothing without a note. */
function note(block: Footer, b: FooterBuilders): Part[] {
  return block.note === undefined ? [] : [space('rule', 1), b.lines('note', block.note, 0)];
}

function columnsParts(block: Footer, b: FooterBuilders): Part[] {
  const brand = block.brand === undefined ? [] : [b.lines('brand', block.brand, block.mark ? 2 : 0)];
  const first = [...brand, ...info(block, b), ...icons(block, b)];
  const columns: Part = {
    kind: 'columns', role: 'columns',
    columns: [first, linkColumn('link', block.linksTitle, block.links, b), linkColumn('help', block.helpTitle, block.help ?? [], b)],
  };
  return [space('pad', 2), columns, ...note(block, b), space('pad', 2)];
}

function centredParts(block: Footer, b: FooterBuilders): Part[] {
  const links = [...block.links, ...(block.help ?? [])];
  const mark = block.mark && block.brand !== undefined ? [space('mark', 2)] : [];
  const row = links.length === 0 ? [] : [space('links-gap', 1), b.chips('links', links, 0)];
  return [space('pad', 2), ...mark, ...b.optional('brand', block.brand, 0), ...info(block, b), ...row, ...icons(block, b), ...note(block, b), space('pad', 2)];
}

function rowParts(block: Footer, b: FooterBuilders): Part[] {
  const labels = [...(block.brand === undefined ? [] : [block.brand]), ...block.links, ...(block.help ?? [])];
  const row = rowChips('row', labels, block.social ?? [], block.brand !== undefined && block.mark === true, b);
  return [space('pad', 2), row, ...note(block, b), space('pad', 2)];
}

export function footerParts(block: Footer, b: FooterBuilders): Part[] {
  switch (block.arrangement) {
    case 'centred': return centredParts(block, b);
    case 'row': return rowParts(block, b);
    default: return columnsParts(block, b);
  }
}
