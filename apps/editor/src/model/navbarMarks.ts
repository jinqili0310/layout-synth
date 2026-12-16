/**
 * What a menu bar with an arrangement draws (SPEC 2.5 "Menu bar arrangements"): its brand, links, the first link as
 * a button (`button`) and the menu button (`compact`), where the solver's `barPlace` puts them at this width. In
 * the compact form the links are not drawn; Preview and a download open them from the menu button (export/live.ts).
 */
import { barPlace, type PartBox } from '@layout-synth/layout';
import type { Ctx } from './markHelpers';

/** The classes of an item: the brand, a link, the first link as a button, or the menu button. */
function itemClass(index: number, button: boolean): string {
  if (index === 0) return 'lc-chip lc-brand';
  if (index < 0) return 'lc-nav-toggle';
  return button ? 'lc-chip lc-link lc-button lc-button-primary lc-nav-button' : 'lc-chip lc-link';
}

export function navbarMarks(c: Ctx, box: PartBox): void {
  if (box.part.kind !== 'bar') return;
  const { labels } = box.part;
  const { items } = barPlace(box.part, c.size, c.width);
  const ordered = [...items].sort((a, b) => (a.index < 0 ? 1 : b.index < 0 ? -1 : a.index - b.index));
  for (const item of ordered) {
    const mark = { cls: itemClass(item.index, item.button === true), left: item.left, top: box.top + item.line * c.L, width: item.width, height: c.L };
    c.out.push(item.index < 0 ? { ...mark, text: '', tip: 'Menu' } : { ...mark, text: labels[item.index] ?? '' });
  }
}
