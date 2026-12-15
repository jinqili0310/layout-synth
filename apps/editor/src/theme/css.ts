/**
 * A pack as CSS: the page's paint slots as `--lp-*` variables on `.lp-page`, and one `.lp-tone-<colour>` rule per
 * section colour, plus the pack's two font families as `--lp-display` and `--lp-body`. page.css names no colour and
 * no family; it only reads these variables. The editor injects this, and Download embeds it.
 */
import { cssFamily } from './fonts';
import { SECTION_COLOURS, schemeColours, type Pack, type Slot } from './packs';

const VARS: readonly [Slot, string][] = [
  ['bg', '--lp-bg'], ['surface', '--lp-surface'], ['soft', '--lp-soft'], ['line', '--lp-line'], ['field', '--lp-field'],
  ['ink', '--lp-ink'], ['muted', '--lp-muted'], ['title', '--lp-title'], ['accent', '--lp-accent'],
  ['onAccent', '--lp-on-accent'], ['tint', '--lp-tint'],
];

function declarations(pack: Pack, tone: (typeof SECTION_COLOURS)[number]): string {
  const c = schemeColours(pack, tone);
  return VARS.map(([slot, name]) => `${name}:${c[slot]}`).join(';');
}

export function themeCss(pack: Pack): string {
  const fonts = `--lp-display:'${cssFamily(pack.fonts.display)}';--lp-body:'${cssFamily(pack.fonts.body)}'`;
  const rules = [`.lp-page{${declarations(pack, 'background')};${fonts}}`];
  for (const tone of SECTION_COLOURS) rules.push(`.lp-page .lp-tone-${tone}{${declarations(pack, tone)};color:var(--lp-ink)}`);
  return rules.join('\n');
}
