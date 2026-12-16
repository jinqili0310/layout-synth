/**
 * The site's menu bar arrangement (SPEC 2.5 "Menu bar arrangements"), chosen in the Site panel (NavbarStyles.tsx).
 * Absent is the original bar, one row of name and links that wraps, so sites saved before there was a choice
 * keep their bar and their stored JSON. Each arrangement collapses to the compact form by the solver's rule.
 */
import type { BarArrangement } from '@layout-synth/layout';
import limitsJson from '../../../../docs/layout/data/limits.json';
import type { Site } from './site';

export type Navbar = BarArrangement;
/** A choice in the chooser: an arrangement, or `inline` for the original bar (no `navbar`). */
export type NavbarChoice = Navbar | 'inline';

export const NAVBARS: readonly Navbar[] = limitsJson.composite.kinds.menu.arrangements.filter(isNavbar);

export const NAVBAR_CHOICES: readonly NavbarChoice[] = ['inline', ...NAVBARS];

export const NAVBAR_NAMES: Readonly<Record<NavbarChoice, string>> = {
  inline: 'In a row: name and links in one row that wraps',
  split: 'Name left, links right',
  centred: 'Centred: name centred, links below',
  button: 'With a button: links left, name centred, the first link as a button',
  middle: 'Name left, links centred',
  compact: 'Compact: name and a menu button that opens the links',
};

export function isNavbar(value: unknown): value is Navbar {
  return value === 'split' || value === 'middle' || value === 'centred' || value === 'button' || value === 'compact';
}

/** A stored arrangement, or undefined (the original bar) when the value is not one. */
export function readNavbar(value: unknown): Navbar | undefined {
  return isNavbar(value) ? value : undefined;
}

export function navbarChoice(site: Site): NavbarChoice {
  return site.navbar ?? 'inline';
}

/**
 * The site with this arrangement; `inline` removes it. The arrangement goes before the logo, the "Back to top"
 * setting and the menu's links, the order readSite reads them in, so a reload stores the same JSON.
 */
export function withNavbar(site: Site, choice: NavbarChoice): Site {
  const { navbar: _old, logo, backToTop, menu, ...rest } = site;
  return { ...rest, ...(choice === 'inline' ? {} : { navbar: choice }), ...(logo ? { logo } : {}), ...(backToTop ? { backToTop } : {}), ...(menu ? { menu } : {}) };
}
