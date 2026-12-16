/**
 * The site's settings: its name, the menu bar across the top of every page with its links (MenuList.tsx) and the
 * footer at the bottom of every page: its info text, its column titles, its Help links and its copyright line, and the
 * "Back to top" button (BackToTopFields.tsx).
 */
import { cleanFooter, cleanName, cleanNote, DEFAULT_HELP_TITLE, DEFAULT_LINKS_TITLE, labelProblem, newFooter, type Site, type SiteFooter, type SitePage } from '../model/site';
import { BackToTopFields } from './BackToTopFields';
import { HelpList, MenuList } from './MenuList';

export interface SitePanelProps {
  site: Site;
  pages: readonly SitePage[];
  onSite(update: (site: Site) => Site, coalesce?: string): void;
}

function withoutFooter(site: Site): Site {
  const next = { ...site };
  delete next.footer;
  return next;
}

function TopFields({ site, pages, onSite }: SitePanelProps) {
  return (
    <fieldset className="fieldset" data-testid="site-top-fields">
      <legend>Top of every page</legend>
      <label className="check-row">
        <input type="checkbox" data-testid="site-top" checked={site.top} onChange={(e) => onSite((s) => ({ ...s, top: e.target.checked }))} />
        Show the menu bar on every page
      </label>
      <MenuList site={site} pages={pages} onSite={onSite} />
    </fieldset>
  );
}

type FooterKey = 'text' | 'note' | 'linksTitle' | 'helpTitle';

/** The site with one footer field set; an empty column title goes back to its default. */
function withFooterField(site: Site, key: FooterKey, value: string): Site {
  if (!site.footer) return site;
  const footer: SiteFooter = { ...site.footer, [key]: value };
  if ((key === 'linksTitle' || key === 'helpTitle') && value.trim() === '') delete footer[key];
  return { ...site, footer };
}

interface FieldProps extends Omit<SitePanelProps, 'pages'> {
  field: FooterKey;
  label: string;
  placeholder?: string;
  warn?: string;
}

function FooterField({ site, onSite, field, label, placeholder, warn }: FieldProps) {
  const value = site.footer?.[field] ?? '';
  return (
    <label className="field-label">
      {label}
      {field === 'text'
        ? <textarea className="input text-area" rows={3} data-testid="site-footer-text" value={value} onChange={(e) => onSite((s) => withFooterField(s, field, e.target.value), 'site:footer')} />
        : <input className="input" data-testid={`site-footer-${field}`} placeholder={placeholder} value={value} onChange={(e) => onSite((s) => withFooterField(s, field, e.target.value), `site:footer-${field}`)} />}
      {warn && <span className="hint warn">{warn}</span>}
    </label>
  );
}

function titleWarn(title: string | undefined, fallback: string): string | undefined {
  const problem = title !== undefined && title.trim() !== '' ? labelProblem(title) : undefined;
  return problem && `${problem} The footer shows “${fallback}” until it fits.`;
}

function FooterFields({ site, pages, onSite }: SitePanelProps) {
  const footer = site.footer;
  const note = footer?.note ?? '';
  return (
    <fieldset className="fieldset" data-testid="site-footer-fields">
      <legend>Bottom of every page</legend>
      <label className="check-row">
        <input
          type="checkbox" data-testid="site-footer" checked={footer !== undefined}
          onChange={(e) => onSite((s) => (e.target.checked ? { ...s, footer: newFooter(s.name) } : withoutFooter(s)))}
        />
        Show a footer on every page
      </label>
      {footer && (
        <>
          <FooterField site={site} onSite={onSite} field="text" label="Info text (address, hours)" warn={cleanFooter(footer.text) === undefined ? 'Write some words, at most 500 characters.' : undefined} />
          <FooterField site={site} onSite={onSite} field="linksTitle" label="Shop column title" placeholder={DEFAULT_LINKS_TITLE} warn={titleWarn(footer.linksTitle, DEFAULT_LINKS_TITLE)} />
          <FooterField site={site} onSite={onSite} field="helpTitle" label="Help column title" placeholder={DEFAULT_HELP_TITLE} warn={titleWarn(footer.helpTitle, DEFAULT_HELP_TITLE)} />
          <HelpList site={site} pages={pages} onSite={onSite} />
          <FooterField site={site} onSite={onSite} field="note" label="Bottom line" warn={note.trim() !== '' && cleanNote(note) === undefined ? 'At most 100 characters.' : undefined} />
        </>
      )}
    </fieldset>
  );
}

export function SitePanel({ site, pages, onSite }: SitePanelProps) {
  return (
    <section className="block-section site-panel" data-testid="site-panel">
      <h3 className="section-title">Site</h3>
      <label className="field-label">
        Site name
        <input className="input" data-testid="site-name-input" value={site.name} onChange={(e) => onSite((s) => ({ ...s, name: e.target.value }), 'site:name')} />
        {cleanName(site.name) === undefined && <span className="hint warn">A short name of a few words, as a menu bar shows it.</span>}
      </label>
      <TopFields site={site} pages={pages} onSite={onSite} />
      <FooterFields site={site} pages={pages} onSite={onSite} />
      <BackToTopFields site={site} onSite={onSite} />
    </section>
  );
}
