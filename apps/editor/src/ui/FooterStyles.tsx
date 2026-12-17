/**
 * The footer's arrangement in its Block tab (SPEC 2.5 footer `arrangement`): one button per arrangement, each a
 * real preview of this site's footer drawn by the same marks as the canvas, in the Look's colours and fonts, at a
 * desktop width on a 12-column grid. The current one is marked; picking another is one undo step. How each
 * collapses on a phone is the solver's rule, not a choice here.
 */
import type { CompositeBlock } from '@layout-synth/layout';
import { FOOTER_ARRANGEMENTS, type FooterArrangement } from '../model/footerBrand';
import type { ChoiceName } from '../model/navbar';
import { SITE_FOOTER, siteFooterBlock, type Site, type SiteFooter, type SitePage } from '../model/site';
import type { Pack } from '../theme/packs';
import { ArrangementThumb, ChoiceText } from './ArrangementThumb';

export interface FooterStylesProps {
  site: Site;
  pages: readonly SitePage[];
  pack: Pack;
  onSite(update: (site: Site) => Site, coalesce?: string): void;
}

export const ARRANGEMENT_NAMES: Readonly<Record<FooterArrangement, ChoiceName>> = {
  columns: { name: 'Columns', note: 'Brand, contact and social left, links in columns' },
  centred: { name: 'Centred', note: 'Everything on one centre line' },
  row: { name: 'One row', note: 'Brand, links and social in a single row' },
};

function withArrangement(site: Site, arrangement: FooterArrangement): Site {
  if (!site.footer) return site;
  const footer: SiteFooter = { ...site.footer, arrangement };
  if (arrangement === 'columns') delete footer.arrangement;
  return { ...site, footer };
}

function FooterThumb({ site, pages, pack, arrangement }: Omit<FooterStylesProps, 'onSite'> & { arrangement: FooterArrangement }) {
  const block = siteFooterBlock(withArrangement(site, arrangement), pages);
  if (block?.kind !== 'footer') return null;
  return <ArrangementThumb block={block as CompositeBlock} pack={pack} tone={site.tones?.[SITE_FOOTER] ?? 'background'} />;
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
          <ChoiceText {...ARRANGEMENT_NAMES[arrangement]} />
        </button>
      ))}
    </div>
  );
}
