/**
 * The footer's arrangement in its Block tab (SPEC 2.5 footer `arrangement`): one button per arrangement, each a
 * real preview of this site's footer drawn by the same marks as the canvas, in the Look's colours and fonts, at a
 * desktop width on a 12-column grid. The current one is marked; picking another is one undo step. How each
 * collapses on a phone is the solver's rule, not a choice here.
 */
import type { CompositeBlock } from '@layout-synth/layout';
import { FOOTER_ARRANGEMENTS, type FooterArrangement } from '../model/footerBrand';
import { SITE_FOOTER, siteFooterBlock, type Site, type SitePage } from '../model/site';
import { ARRANGEMENT_NAMES, withFooterArrangement } from '../model/siteArrangements';
import type { Pack } from '../theme/packs';
import { ArrangementThumb, ChoiceText } from './ArrangementThumb';

export interface FooterStylesProps {
  site: Site;
  pages: readonly SitePage[];
  pack: Pack;
  onSite(update: (site: Site) => Site, coalesce?: string): void;
}

function FooterThumb({ site, pages, pack, arrangement }: Omit<FooterStylesProps, 'onSite'> & { arrangement: FooterArrangement }) {
  const block = siteFooterBlock(withFooterArrangement(site, arrangement), pages);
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
          onClick={() => arrangement !== current && props.onSite((s) => withFooterArrangement(s, arrangement))}
        >
          <FooterThumb site={props.site} pages={props.pages} pack={props.pack} arrangement={arrangement} />
          <ChoiceText {...ARRANGEMENT_NAMES[arrangement]} />
        </button>
      ))}
    </div>
  );
}
