/**
 * The footer's arrangement in its Block tab (SPEC 2.5 footer `arrangement`): one button per arrangement, each a
 * real preview of this site's footer drawn by the same marks as the canvas, in the Look's colours and fonts, at a
 * desktop width on a 12-column grid. The current one is marked; picking another is one undo step. How each
 * collapses on a phone is the solver's rule, not a choice here.
 */
import { compositeNeed, compositeParts, type CompositeBlock, type PartGrid } from '@layout-synth/layout';
import { compositeMarks } from '../model/compositeMarks';
import { FOOTER_ARRANGEMENTS, type FooterArrangement } from '../model/footerBrand';
import { markStyle } from '../model/markHelpers';
import { SITE_FOOTER, siteFooterBlock, type Site, type SiteFooter, type SitePage } from '../model/site';
import { packPageFonts } from '../theme/fonts';
import type { Pack } from '../theme/packs';

export interface FooterStylesProps {
  site: Site;
  pages: readonly SitePage[];
  pack: Pack;
  onSite(update: (site: Site) => Site, coalesce?: string): void;
}

export const ARRANGEMENT_NAMES: Readonly<Record<FooterArrangement, string>> = {
  columns: 'Columns: brand, contact and social left, links in columns',
  centred: 'Centred: everything on one centre line',
  row: 'Compact: one row of brand, links and social',
};

/** The preview's page: a desktop footer box on a 12-column grid, at the editor's body size. */
const W = 1104;
const PAD = 48;
const GRID: PartGrid = { columns: 12, gutter: 24 };
const SIZE = 16;
const L = 24;
const THUMB = 260;

function withArrangement(site: Site, arrangement: FooterArrangement): Site {
  if (!site.footer) return site;
  const footer: SiteFooter = { ...site.footer, arrangement };
  if (arrangement === 'columns') delete footer.arrangement;
  return { ...site, footer };
}

function FooterThumb({ site, pages, pack, arrangement }: Omit<FooterStylesProps, 'onSite'> & { arrangement: FooterArrangement }) {
  const block = siteFooterBlock(withArrangement(site, arrangement), pages);
  if (block?.kind !== 'footer') return null;
  const footer = block as CompositeBlock;
  const fonts = packPageFonts(pack);
  const height = compositeNeed(compositeParts(footer, fonts.body, fonts.display), SIZE, L, W, GRID);
  const marks = compositeMarks(footer, SIZE, L, W, height, fonts, { grid: GRID });
  const scale = THUMB / (W + 2 * PAD);
  const tone = site.tones?.[SITE_FOOTER] ?? 'background';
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

export function FooterStyles(props: FooterStylesProps) {
  const current = props.site.footer?.arrangement ?? 'columns';
  return (
    <div className="footer-styles" role="radiogroup" aria-label="Footer arrangement" data-testid="footer-styles">
      <span className="field-label">Arrangement</span>
      {FOOTER_ARRANGEMENTS.map((arrangement) => (
        <button
          key={arrangement} type="button" role="radio" aria-checked={arrangement === current}
          className={arrangement === current ? 'footer-style on' : 'footer-style'} data-testid="footer-style" data-arrangement={arrangement}
          onClick={() => arrangement !== current && props.onSite((s) => withArrangement(s, arrangement))}
        >
          <FooterThumb site={props.site} pages={props.pages} pack={props.pack} arrangement={arrangement} />
          <span className="footer-style-name">{ARRANGEMENT_NAMES[arrangement]}</span>
        </button>
      ))}
    </div>
  );
}
