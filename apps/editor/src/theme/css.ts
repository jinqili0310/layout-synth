/**
 * A pack as CSS: the page's paint slots as `--lp-*` variables on `.lp-page`, and one `.lp-tone-<colour>` rule per
 * section colour. page.css names no colour; it only reads these variables. The editor injects this, and Download
 * embeds it.
 */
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
  const rules = [`.lp-page{${declarations(pack, 'background')}}`];
  for (const tone of SECTION_COLOURS) rules.push(`.lp-page .lp-tone-${tone}{${declarations(pack, tone)};color:var(--lp-ink)}`);
  return rules.join('\n');
}
