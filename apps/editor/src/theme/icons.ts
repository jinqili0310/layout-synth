/**
 * The card icons (SPEC 2.5 `card.icon`): a small fixed set of simple line drawings, bundled here, so a page never
 * loads an icon from anywhere. A card draws its icon as a mask in the Look's accent colour (page.css `.lc-icon`);
 * themeCss writes one rule per icon, and the Block tab's picker draws the same paths.
 */
import { LIMITS } from '../model/limits';

/** Paths on a 24 by 24 grid, stroked at 1.75 with round ends. */
export const ICON_PATHS: Readonly<Record<string, string>> = {
  cup: 'M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 11h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3.5c-.8 1 .8 2 0 3M12.5 3.5c-.8 1 .8 2 0 3',
  bean: 'M12 3c4 0 7 3.8 7 9s-3 9-7 9-7-3.8-7-9 3-9 7-9zM12 4c-2.5 3-2.5 5 0 8s2.5 5 0 8',
  leaf: 'M5 19C5 10 10 5 19 5c0 9-5 14-14 14zM5 19l8-8',
  truck: 'M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19.5a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5M17 19.5a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5',
  gift: 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C10 3 6.5 4 7.5 7M12 7c2-4 5.5-3 4.5 0',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  heart: 'M12 20s-7.5-4.5-7.5-10.2A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.5 2.6C19.5 15.5 12 20 12 20z',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z',
  pin: 'M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5',
  mail: 'M3 6h18v12H3zM3 6l9 7 9-7',
};

export const ICON_NAMES: Readonly<Record<string, string>> = {
  cup: 'Cup', bean: 'Bean', leaf: 'Leaf', truck: 'Delivery', gift: 'Gift', clock: 'Clock', heart: 'Heart', star: 'Star', pin: 'Map pin', mail: 'Mail',
};

export const CARD_ICONS: readonly string[] = LIMITS.composite.cardIcons;

/** An icon as an SVG document, stroked in `colour`. */
export function iconSvg(name: string, colour = 'black'): string {
  const d = ICON_PATHS[name] ?? '';
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='${colour}' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round'><path d='${d}'/></svg>`;
}

/** One CSS rule per icon: the drawing as the mask of `.lc-icon-<name>`. */
export function iconCss(): string {
  return CARD_ICONS.map((name) => `.lc-icon-${name}{--lc-icon:url("data:image/svg+xml,${encodeURIComponent(iconSvg(name))}")}`).join('\n');
}
