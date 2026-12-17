/**
 * A menu bar's `bar(F)` part (SPEC 2.5 "Menu bar arrangements"): where its brand, links and buttons go in an
 * arrangement, and the compact form it collapses to when that arrangement does not fit the box.
 */
import { UNITS_PER_EM as U } from './data';
import type { Block } from './types.generated';

export type BarArrangement = NonNullable<Extract<Block, { kind: 'menu' }>['arrangement']>;

/** The part: the brand's and the links' advances in font units, and their labels (brand first) for renderers. */
export interface BarPart {
  kind: 'bar';
  role: string;
  arrangement: BarArrangement;
  labels: readonly string[];
  brand: number;
  links: Int32Array;
}

/** A logo `m` before the brand (SPEC 2.5): `m/2` em and half an em of gap; nothing without one. */
export function logoUnits(logo: number | undefined): number {
  return logo === undefined ? 0 : ((logo + 1) * U) / 2;
}

/** The menu button: 1.5 em, drawn `L` square. */
export const MENU_BUTTON_UNITS = (3 * U) / 2;

/** `R(x...)`: the advances and an em between neighbours; 0 for none. */
function run(units: ArrayLike<number>, from = 0): number {
  let total = 0;
  for (let i = from; i < units.length; i++) total += (units[i] ?? 0) + (i > from ? U : 0);
  return total;
}

const fits = (units: number, size: number, width: number): boolean => units * size <= (width - 1) * U;

function arrangementFits(part: BarPart, size: number, width: number): boolean {
  const { brand: b, links } = part;
  const all = run(links);
  switch (part.arrangement) {
    case 'split': return fits(b + 2 * U + all, size, width);
    case 'middle': return fits(2 * (b + 2 * U) + all, size, width);
    case 'centred': return fits(b, size, width) && fits(all, size, width);
    case 'button': return fits(2 * Math.max(run(links, 1), (links[0] ?? 0) + 2 * U) + b + 4 * U, size, width);
    case 'compact': return true;
  }
}

/** The form a bar draws at this width: its arrangement when it has a link and that fits, else `compact`. */
export function barForm(part: BarPart, size: number, width: number): BarArrangement {
  return part.links.length > 0 && arrangementFits(part, size, width) ? part.arrangement : 'compact';
}

/** Height in lines of `L`, or -1 when even the compact form overflows. */
export function barLines(part: BarPart, size: number, width: number): number {
  const form = barForm(part, size, width);
  if (form === 'compact') {
    const need = part.links.length > 0 ? part.brand + U + MENU_BUTTON_UNITS : part.brand;
    return fits(need, size, width) ? 1 : -1;
  }
  return form === 'centred' ? 2 : 1;
}

/** One placed item of a bar, in px from the box's top left: the brand (index 0), a link (1...) or the menu button (-1). */
export interface BarItem {
  index: number;
  left: number;
  line: number;
  width: number;
  /** The first link drawn as a button (`button`). */
  button?: true;
}

export interface BarPlace {
  form: BarArrangement;
  items: BarItem[];
}

/** Items of a run starting at `left`, at `size`: one per advance, an em apart. */
function placeRun(units: ArrayLike<number>, from: number, left: number, line: number, size: number): BarItem[] {
  const out: BarItem[] = [];
  let x = left;
  for (let i = from; i < units.length; i++) {
    const width = ((units[i] ?? 0) * size) / U;
    out.push({ index: i + 1, left: x, line, width });
    x += width + size;
  }
  return out;
}

/** Where a renderer draws each item of the bar at this width (SPEC 2.5, "Drawn as"). */
export function barPlace(part: BarPart, size: number, width: number): BarPlace {
  const px = (units: number): number => (units * size) / U;
  const form = barForm(part, size, width);
  const brand: BarItem = { index: 0, left: 0, line: 0, width: px(part.brand) };
  const { links } = part;
  const end = width - 1;
  switch (form) {
    case 'split': return { form, items: [brand, ...placeRun(links, 0, end - px(run(links)), 0, size)] };
    case 'middle': return { form, items: [brand, ...placeRun(links, 0, (width - px(run(links))) / 2, 0, size)] };
    case 'centred': return { form, items: [{ ...brand, left: (width - brand.width) / 2 }, ...placeRun(links, 0, (width - px(run(links))) / 2, 1, size)] };
    case 'button': {
      const button = px((links[0] ?? 0) + 2 * U);
      const first: BarItem = { index: 1, left: end - button, line: 0, width: button, button: true };
      return { form, items: [{ ...brand, left: (width - brand.width) / 2 }, first, ...placeRun(links, 1, 0, 0, size)] };
    }
    case 'compact': {
      const menu = px(MENU_BUTTON_UNITS);
      return { form, items: links.length > 0 ? [brand, { index: -1, left: end - menu, line: 0, width: menu }] : [brand] };
    }
  }
}
