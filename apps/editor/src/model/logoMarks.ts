/**
 * The brand mark (docs/editor/site.md "Logo"): a box with the site name's initial on the theme's mark colours
 * (theme/markColours.ts), which an uploaded logo paints over (model/logo.ts logoCss). In a menu bar with a `logo` m
 * (SPEC 2.5) it is m/2 em wide and at most 1.5 em tall, before the brand's text and half an em clear of it.
 */
import type { Ctx, Mark } from './markHelpers';

/** The brand's initial: its first letter or digit, in capitals. */
export function markInitial(brand: string): string {
  return (/[\p{L}\p{N}]/u.exec(brand)?.[0] ?? '').toUpperCase();
}

/** A mark box with the brand's initial. */
export function brandMark(brand: string, left: number, top: number, width: number, height: number): Mark {
  const side = Math.min(width, height);
  return { cls: 'lc-mark', left, top, width, height, text: markInitial(brand), size: Math.round(side * 0.55), lineHeight: height };
}

/** In the menu marks drawn from `start` on, the brand's chip split into its logo box and its text after it. */
export function menuLogoMarks(c: Ctx, start: number, logo: number | undefined): void {
  if (logo === undefined) return;
  const index = c.out.findIndex((mark, i) => i >= start && mark.cls.includes('lc-brand'));
  const brand = c.out[index];
  if (!brand) return;
  const width = Math.round((logo * c.size) / 2);
  const height = Math.min(brand.height, Math.round(1.5 * c.size));
  const shift = Math.round(((logo + 1) * c.size) / 2);
  c.out[index] = { ...brand, left: brand.left + shift, width: Math.max(0, brand.width - shift) };
  c.out.push(brandMark(brand.text ?? '', brand.left, brand.top + Math.floor((brand.height - height) / 2), width, height));
}
