/**
 * The menu bar's arrangement in the Site panel (SPEC 2.5 "Menu bar arrangements"; docs/editor/site.md): one button
 * per arrangement, each a real preview of this site's bar (its name, its pages' links) drawn by the same marks as
 * the canvas, in the Look's colours and fonts, at a desktop width on a 12-column grid. The current one is marked;
 * picking another is one undo step. Each collapses to the compact form by the solver's rule where its links do not
 * fit, so a phone shows the name and a menu button whichever is picked.
 */
import { compositeNeed, compositeParts, type CompositeBlock, type PartGrid } from '@layout-synth/layout';
import { compositeMarks } from '../model/compositeMarks';
import { markStyle } from '../model/markHelpers';
import { NAVBAR_CHOICES, NAVBAR_NAMES, navbarChoice, withNavbar, type NavbarChoice } from '../model/navbar';
import { SITE_TOP, siteTopBlock, type Site, type SitePage } from '../model/site';
import { packPageFonts } from '../theme/fonts';
import type { Pack } from '../theme/packs';

export interface NavbarStylesProps {
  site: Site;
  pages: readonly SitePage[];
  pack: Pack;
  onSite(update: (site: Site) => Site, coalesce?: string): void;
}

/** The preview's page: a desktop menu bar box on a 12-column grid, at the editor's body size. */
const W = 1104;
const PAD = 48;
const GRID: PartGrid = { columns: 12, gutter: 24 };
const SIZE = 16;
const L = 24;
const THUMB = 260;

function NavbarThumb({ site, pages, pack, choice }: Omit<NavbarStylesProps, 'onSite'> & { choice: NavbarChoice }) {
  const block = siteTopBlock(withNavbar(site, choice), pages) as CompositeBlock;
  const fonts = packPageFonts(pack);
  const height = compositeNeed(compositeParts(block, fonts.body, fonts.display), SIZE, L, W, GRID);
  const marks = compositeMarks(block, SIZE, L, W, height, fonts, { grid: GRID });
  const scale = THUMB / (W + 2 * PAD);
  const tone = site.tones?.[SITE_TOP] ?? 'background';
  return (
    <span className="footer-thumb" style={{ width: THUMB, height: Math.ceil(height * scale) }} aria-hidden="true">
      <span className="lp-page footer-thumb-page" data-theme={pack.id} style={{ width: W + 2 * PAD, height, transform: `scale(${scale})` }}>
        <span className={`footer-thumb-tone lp-tone-${tone}`}>
          <span className="footer-thumb-box" style={{ left: PAD, top: 0, width: W, height, fontSize: `${SIZE}px`, lineHeight: `${L}px` }}>
            {marks.map((m, i) => <span key={i} className={`lc ${m.cls}`} style={markStyle(m)}>{m.text}</span>)}
          </span>
        </span>
      </span>
    </span>
  );
}

export function NavbarStyles(props: NavbarStylesProps) {
  const current = navbarChoice(props.site);
  return (
    <div className="footer-styles navbar-styles" role="radiogroup" aria-label="Menu bar arrangement" data-testid="navbar-styles">
      <span className="field-label">Menu bar</span>
      {NAVBAR_CHOICES.map((choice) => (
        <button
          key={choice} type="button" role="radio" aria-checked={choice === current}
          className={choice === current ? 'footer-style navbar-style on' : 'footer-style navbar-style'} data-testid="navbar-style" data-arrangement={choice}
          onClick={() => choice !== current && props.onSite((s) => withNavbar(s, choice))}
        >
          <NavbarThumb site={props.site} pages={props.pages} pack={props.pack} choice={choice} />
          <span className="footer-style-name">{NAVBAR_NAMES[choice]}</span>
        </button>
      ))}
      <span className="hint">Except “In a row”, which wraps, a bar whose links do not fit, as on a phone, shows the name and a menu button.</span>
    </div>
  );
}
