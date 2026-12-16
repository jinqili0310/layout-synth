/**
 * The footer's branding in its Block tab: the brand mark, a tagline and the contact lines (address, hours, email,
 * phone), each optional and checked against the footer's word rules as it is typed (SPEC 2.5). A field left empty
 * adds nothing to the footer; one that breaks a rule is flagged and left out until it is fixed.
 */
import { CONTACT_FIELDS, CONTACT_NAMES, contactProblem, taglineProblem, type ContactField } from '../model/footerBrand';
import type { Site, SiteFooter } from '../model/site';

export interface FooterBrandProps {
  site: Site;
  onSite(update: (site: Site) => Site, coalesce?: string): void;
}

function withFooter(site: Site, edit: (footer: SiteFooter) => SiteFooter): Site {
  return site.footer ? { ...site, footer: edit({ ...site.footer }) } : site;
}

function setTagline(footer: SiteFooter, value: string): SiteFooter {
  if (value === '') delete footer.tagline;
  else footer.tagline = value;
  return footer;
}

function setMark(footer: SiteFooter, on: boolean): SiteFooter {
  if (on) footer.mark = true;
  else delete footer.mark;
  return footer;
}

function setContact(footer: SiteFooter, field: ContactField, value: string): SiteFooter {
  const contact = { ...footer.contact };
  if (value === '') delete contact[field];
  else contact[field] = value;
  if (Object.keys(contact).length === 0) delete footer.contact;
  else footer.contact = contact;
  return footer;
}

function Warn({ problem, id }: { problem: string | undefined; id: string }) {
  return problem ? <span className="hint warn" data-testid={`${id}-warn`}>{`${problem} The footer leaves it out until it fits.`}</span> : null;
}

const PLACEHOLDERS: Readonly<Record<ContactField, string>> = {
  address: '14 Mill Lane, Fernwood', hours: 'Mon to Sat, 8 to 4', email: 'hello@example.com', phone: '555 0123',
};

export function FooterBrandFields({ site, onSite }: FooterBrandProps) {
  const footer = site.footer;
  if (!footer) return null;
  const tagline = footer.tagline ?? '';
  return (
    <div className="footer-brand-fields" data-testid="footer-brand-fields">
      <label className="check-row">
        <input type="checkbox" data-testid="site-footer-mark" checked={footer.mark === true} onChange={(e) => onSite((s) => withFooter(s, (f) => setMark(f, e.target.checked)))} />
        Show a brand mark (the name’s initial, in the Look’s accent)
      </label>
      <label className="field-label">
        Tagline
        <input className="input" data-testid="site-footer-tagline" placeholder="A short line about the shop" value={tagline} onChange={(e) => onSite((s) => withFooter(s, (f) => setTagline(f, e.target.value)), 'site:footer-tagline')} />
        <Warn problem={taglineProblem(tagline)} id="site-footer-tagline" />
      </label>
      {CONTACT_FIELDS.map((field) => {
        const value = footer.contact?.[field] ?? '';
        return (
          <label key={field} className="field-label">
            {CONTACT_NAMES[field]}
            <input
              className="input" data-testid={`site-footer-${field}`} placeholder={PLACEHOLDERS[field]} value={value}
              onChange={(e) => onSite((s) => withFooter(s, (f) => setContact(f, field, e.target.value)), `site:footer-${field}`)}
            />
            <Warn problem={contactProblem(value)} id={`site-footer-${field}`} />
          </label>
        );
      })}
    </div>
  );
}
