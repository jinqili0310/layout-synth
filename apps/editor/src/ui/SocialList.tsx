/**
 * The footer's social links in its Block tab, one summary row each (R51, ItemRows.tsx) that opens to its value: a
 * platform from a fixed set, its URL or handle (checked as it is typed), moved up or down or removed, and "+ Add"
 * for a platform not in the list yet, at most MAX_SOCIAL. A link with an empty or unusable value is kept here but
 * not shown in the footer. Each edit is one undo step; typing in one value is one step.
 */
import { kindsOff, MAX_SOCIAL, SOCIAL_NAMES, socialEdits, socialProblem, type SocialKind, type SocialLink } from '../model/footerSocial';
import type { Site, SiteFooter } from '../model/site';
import { socialSvg } from '../theme/socialIcons';
import { ItemAction, ItemAdd, ItemRow, useOpenItem } from './ItemRows';

export interface SocialListProps {
  site: Site;
  onSite(update: (site: Site) => Site, coalesce?: string): void;
}

type Edit = (links: SocialLink[]) => SocialLink[];

/** The site with its footer's social list edited; an emptied list is dropped, so the footer is as it was. */
function withSocial(site: Site, edit: Edit): Site {
  if (!site.footer) return site;
  const social = edit(site.footer.social ?? []);
  const footer: SiteFooter = { ...site.footer, social };
  if (social.length === 0) delete footer.social;
  return { ...site, footer };
}

function SocialGlyph({ kind }: { kind: SocialKind }) {
  return <img className="social-glyph" alt="" width={16} height={16} src={`data:image/svg+xml,${encodeURIComponent(socialSvg(kind, '#52525b'))}`} />;
}

interface RowProps extends SocialListProps {
  link: SocialLink;
  index: number;
  count: number;
  open: boolean;
  onToggle(): void;
  onRemoved(): void;
}

function SocialRow({ link, index, count, onSite, open, onToggle, onRemoved }: RowProps) {
  const name = SOCIAL_NAMES[link.kind];
  const problem = socialProblem(link);
  const warn = problem && `${problem} The footer leaves ${name} out until it is fixed.`;
  const edit = (e: Edit, coalesce?: string): void => onSite((s) => withSocial(s, e), coalesce);
  const actions = (
    <>
      <ItemAction icon="up" label={`Move ${name} up`} testId="social-link-up" disabled={index === 0} onClick={() => edit(socialEdits.move(index, -1))} />
      <ItemAction icon="down" label={`Move ${name} down`} testId="social-link-down" disabled={index === count - 1} onClick={() => edit(socialEdits.move(index, 1))} />
      <ItemAction icon="close" label={`Remove ${name}`} testId="social-link-remove" onClick={() => { edit(socialEdits.remove(index)); onRemoved(); }} />
    </>
  );
  return (
    <ItemRow
      testId="social-link" data={{ kind: link.kind }} icon={<SocialGlyph kind={link.kind} />} title={name}
      detail={link.value.trim() || 'No link yet'} warn={warn} open={open} onToggle={onToggle} actions={actions}
    >
      <label className="field-label">{link.kind === 'email' ? 'Email address' : 'Link or handle'}
        <input
          className="input" aria-label={`${name} link or handle`} data-testid="social-link-value" value={link.value} aria-invalid={problem !== undefined}
          placeholder={link.kind === 'email' ? 'hello@example.com' : '@yourshop or https://…'}
          onChange={(e) => edit(socialEdits.set(index, e.target.value), `site:social:${link.kind}`)}
        />
      </label>
      {warn && <span className="hint warn" data-testid="social-link-warn">{warn}</span>}
    </ItemRow>
  );
}

export function SocialList({ site, onSite }: SocialListProps) {
  const links = site.footer?.social ?? [];
  const off = kindsOff(links);
  const open = useOpenItem<SocialKind>('social');
  return (
    <div className="menu-list" data-testid="social-list">
      <span className="field-label">Social links</span>
      {links.length === 0 && <span className="hint">No social links: the footer shows no icons.</span>}
      <ul className="item-list">
        {links.map((link, i) => (
          <SocialRow
            key={link.kind} link={link} index={i} count={links.length} site={site} onSite={onSite}
            open={open.open === link.kind} onToggle={() => open.toggle(link.kind)} onRemoved={() => open.open === link.kind && open.show(null)}
          />
        ))}
      </ul>
      <ItemAdd>
        {off.length > 0
          ? (
            <select
              className="input" aria-label="Add a social link" data-testid="social-add" value=""
              onChange={(e) => {
                const kind = off.find((k) => k === e.target.value);
                if (!kind) return;
                onSite((s) => withSocial(s, socialEdits.add(kind)));
                open.show(kind);
              }}
            >
              <option value="">+ Add a social link…</option>
              {off.map((kind) => <option key={kind} value={kind}>{SOCIAL_NAMES[kind]}</option>)}
            </select>
          )
          : <span className="hint">{links.length >= MAX_SOCIAL ? `At most ${MAX_SOCIAL} social links.` : 'Every platform is in the list.'}</span>}
      </ItemAdd>
    </div>
  );
}
