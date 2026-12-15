/**
 * The site's settings: its name, the menu bar across the top of every page (its links are the pages, so they
 * are shown, not edited) and the footer at the bottom of every page.
 */
import { cleanFooter, cleanName, footerText, type Site } from '../model/site';

export interface SitePanelProps {
  site: Site;
  links: readonly string[];
  onSite(update: (site: Site) => Site, coalesce?: string): void;
}

function withoutFooter(site: Site): Site {
  const next = { ...site };
  delete next.footer;
  return next;
}

function TopFields({ site, links, onSite }: SitePanelProps) {
  return (
    <fieldset className="fieldset" data-testid="site-top-fields">
      <legend>Top of every page</legend>
      <label className="check-row">
        <input type="checkbox" data-testid="site-top" checked={site.top} onChange={(e) => onSite((s) => ({ ...s, top: e.target.checked }))} />
        Show the menu bar on every page
      </label>
      <p className="section-help">Links follow your pages: add, rename or delete a page and the menu changes with it.</p>
      <ul className="site-links" data-testid="site-links">
        {links.map((link, i) => <li key={`${i}-${link}`}>{link}</li>)}
      </ul>
    </fieldset>
  );
}

function FooterFields({ site, onSite }: Omit<SitePanelProps, 'links'>) {
  const text = site.footer?.text;
  return (
    <fieldset className="fieldset" data-testid="site-footer-fields">
      <legend>Bottom of every page</legend>
      <label className="check-row">
        <input
          type="checkbox" data-testid="site-footer" checked={text !== undefined}
          onChange={(e) => onSite((s) => (e.target.checked ? { ...s, footer: { text: footerText(s.name) } } : withoutFooter(s)))}
        />
        Show a footer on every page
      </label>
      {text !== undefined && (
        <label className="field-label">
          Footer text
          <textarea className="input text-area" rows={3} data-testid="site-footer-text" value={text} onChange={(e) => onSite((s) => ({ ...s, footer: { text: e.target.value } }), 'site:footer')} />
          {cleanFooter(text) === undefined && <span className="hint warn">Write some words, at most 500 characters.</span>}
        </label>
      )}
    </fieldset>
  );
}

export function SitePanel({ site, links, onSite }: SitePanelProps) {
  return (
    <section className="block-section site-panel" data-testid="site-panel">
      <h3 className="section-title">Site</h3>
      <label className="field-label">
        Site name
        <input className="input" data-testid="site-name-input" value={site.name} onChange={(e) => onSite((s) => ({ ...s, name: e.target.value }), 'site:name')} />
        {cleanName(site.name) === undefined && <span className="hint warn">A short name of a few words, as a menu bar shows it.</span>}
      </label>
      <TopFields site={site} links={links} onSite={onSite} />
      <FooterFields site={site} onSite={onSite} />
    </section>
  );
}
