/**
 * A pack as CSS: the page's paint slots as `--lp-*` variables on `.lp-page`, and one `.lp-tone-<colour>` rule per
 * section colour, plus the pack's two font families as `--lp-display` and `--lp-body`. page.css names no colour and
 * no family; it only reads these variables. `--lp-mark` and `--lp-on-mark` are the brand mark's box and letter (markColours.ts). `--lp-edge` is the accent edge of a card or price, its top border: the
 * tone's accent 3 px wide (`--lp-edge-width`), or the border's own line in a pack without one. It is written per tone, since a var() in a custom property resolves where it
 * is declared. The card icons' and social icons' masks follow (icons.ts, socialIcons.ts). The editor injects this, and Download embeds it.
 */
import { cssFamily } from './fonts';
import { iconCss } from './icons';
import { markColours } from './markColours';
import { socialCss } from './socialIcons';
import { SECTION_COLOURS, schemeColours, type Pack, type Slot } from './packs';

const VARS: readonly [Slot, string][] = [
  ['bg', '--lp-bg'], ['surface', '--lp-surface'], ['soft', '--lp-soft'], ['line', '--lp-line'], ['field', '--lp-field'],
  ['ink', '--lp-ink'], ['muted', '--lp-muted'], ['title', '--lp-title'], ['accent', '--lp-accent'],
  ['onAccent', '--lp-on-accent'], ['tint', '--lp-tint'],
];

function declarations(pack: Pack, tone: (typeof SECTION_COLOURS)[number]): string {
  const c = schemeColours(pack, tone);
  const edge = pack.edge === false ? `--lp-edge:${c.line};--lp-edge-width:1px` : `--lp-edge:${c.accent};--lp-edge-width:3px`;
  const { mark, onMark } = markColours(c);
  return [...VARS.map(([slot, name]) => `${name}:${c[slot]}`), edge, `--lp-mark:${mark};--lp-on-mark:${onMark}`].join(';');
}

export function themeCss(pack: Pack): string {
  const fonts = `--lp-display:'${cssFamily(pack.fonts.display)}';--lp-body:'${cssFamily(pack.fonts.body)}'`;
  const rules = [`.lp-page{${declarations(pack, 'background')};${fonts}}`];
  for (const tone of SECTION_COLOURS) rules.push(`.lp-page .lp-tone-${tone}{${declarations(pack, tone)};color:var(--lp-ink)}`);
  rules.push(iconCss(), socialCss());
  return rules.join('\n');
}
