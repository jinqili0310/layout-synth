/**
 * The menu bar's arrangement in the Site panel (SPEC 2.5 "Menu bar arrangements"; docs/editor/site.md): one button
 * per arrangement, each a real preview of this site's bar (its name, its pages' links) drawn by the same marks as
 * the canvas, in the Look's colours and fonts, at a desktop width on a 12-column grid. The current one is marked;
 * picking another is one undo step. Each collapses to the compact form by the solver's rule where its links do not
 * fit, so a phone shows the name and a menu button whichever is picked.
 */
import type { CompositeBlock } from '@layout-synth/layout';
import { NAVBAR_CHOICES, NAVBAR_NAMES, navbarChoice, withNavbar, type NavbarChoice } from '../model/navbar';
import { SITE_TOP, siteTopBlock, type Site, type SitePage } from '../model/site';
import type { Pack } from '../theme/packs';
import { ArrangementThumb, ChoiceText } from './ArrangementThumb';

export interface NavbarStylesProps {
  site: Site;
  pages: readonly SitePage[];
  pack: Pack;
  onSite(update: (site: Site) => Site, coalesce?: string): void;
}

function NavbarThumb({ site, pages, pack, choice }: Omit<NavbarStylesProps, 'onSite'> & { choice: NavbarChoice }) {
  const block = siteTopBlock(withNavbar(site, choice), pages) as CompositeBlock;
  return <ArrangementThumb block={block} pack={pack} tone={site.tones?.[SITE_TOP] ?? 'background'} />;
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
          <ChoiceText {...NAVBAR_NAMES[choice]} />
        </button>
      ))}
      <span className="hint">Where the links do not fit, as on a phone, a bar shows the name and a menu button; “In a row” wraps instead.</span>
    </div>
  );
}
