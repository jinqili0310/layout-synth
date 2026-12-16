/**
 * A footer's parts by arrangement (SPEC 2.5 "Footer arrangements"), read off the spec with the verifier's own text
 * measurement: columns on the grid, everything centred, or one row of chips with the social icons at its end.
 */
import { UNITS_PER_EM, type FontTable } from '../data';
import { fits, wordAdvance } from '../text';
import type { CompositeBlock } from '../types';
import { columns, linkColumn, pad, textIn, type PartFn } from './surface';

type Footer = Extract<CompositeBlock, { kind: 'footer' }>;

/** An icon is 1.5 em wide; a brand's mark adds 1.5 em and half an em of gap in front of it. */
const ICON = (3 * UNITS_PER_EM) / 2;
const MARK = 2 * UNITS_PER_EM;

/** Units broken greedily one em apart at measure W - 1, each line one line tall (`chips(X, 0, K)`). */
function units(widths: readonly number[]): PartFn {
  return (size, width) => {
    let rows = 0;
    let used = -1;
    let overflow = false;
    for (const unit of widths) {
      if (!fits(unit, size, width)) overflow = true;
      if (used >= 0 && fits(used + UNITS_PER_EM + unit, size, width)) used += UNITS_PER_EM + unit;
      else {
        rows += 1;
        used = unit;
      }
    }
    return { lines: rows, overflow };
  };
}

function info(block: Footer, font: FontTable): PartFn[] {
  return [
    ...(block.tagline === undefined ? [] : [textIn(block.tagline, 0, font)]),
    textIn(block.text, 0, font),
    ...(block.contact ?? []).map((line) => textIn(line, 0, font)),
  ];
}

function icons(block: Footer): PartFn[] {
  const social = block.social ?? [];
  return social.length === 0 ? [] : [pad(1), units(social.map(() => ICON))];
}

function note(block: Footer, font: FontTable): PartFn[] {
  return block.note === undefined ? [] : [pad(1), textIn(block.note, 0, font)];
}

function columnsArrangement(block: Footer, font: FontTable): PartFn[] {
  const brand = block.brand === undefined ? [] : [textIn(block.brand, block.mark === true ? 2 : 0, font)];
  const body = columns([[...brand, ...info(block, font), ...icons(block)], linkColumn(block.linksTitle, block.links, font), linkColumn(block.helpTitle, block.help ?? [], font)]);
  return [pad(2), body, ...note(block, font), pad(2)];
}

function centredArrangement(block: Footer, font: FontTable): PartFn[] {
  const links = [...block.links, ...(block.help ?? [])];
  const brand = block.brand === undefined ? [] : [...(block.mark === true ? [pad(2)] : []), textIn(block.brand, 0, font)];
  const row = links.length === 0 ? [] : [pad(1), units(links.map((link) => wordAdvance(link, font)))];
  return [pad(2), ...brand, ...info(block, font), ...row, ...icons(block), ...note(block, font), pad(2)];
}

function rowArrangement(block: Footer, font: FontTable): PartFn[] {
  const brand = block.brand === undefined ? [] : [wordAdvance(block.brand, font) + (block.mark === true ? MARK : 0)];
  const widths = [...brand, ...[...block.links, ...(block.help ?? [])].map((link) => wordAdvance(link, font)), ...(block.social ?? []).map(() => ICON)];
  return [pad(2), units(widths), ...note(block, font), pad(2)];
}

export function footerParts(block: Footer, font: FontTable): PartFn[] {
  if (block.arrangement === 'centred') return centredArrangement(block, font);
  if (block.arrangement === 'row') return rowArrangement(block, font);
  return columnsArrangement(block, font);
}

/** SPEC 2.5 "First baseline" for a footer, in half lines: under its top padding, or the centred mark's two lines too. */
export function footerBaseline(block: Footer): number | undefined {
  if (block.arrangement === 'centred') return block.mark === true && block.brand !== undefined ? 8 : 4;
  if (block.arrangement !== 'row') return 4;
  const chips = (block.brand === undefined ? 0 : 1) + block.links.length + (block.help?.length ?? 0) + (block.social?.length ?? 0);
  if (chips > 0) return 4;
  return block.note === undefined ? undefined : 6;
}
