/**
 * The menu bar's links as a checklist of the site's pages (R41; docs/editor/site.md): the pages in the menu come
 * first, in menu order, each with a tick, a label (empty is the page title) and up and down; then the pages not in
 * it, in the page list's order, unticked. A tick adds the page's link at the end and an untick removes it, so a
 * link always goes to a page that exists. Labels follow the solver's label rules (SPEC 2.5): one that breaks them
 * is flagged, and the page title is shown until it is fixed. The menu holds at most MAX_LINKS links. Links to web
 * addresses outside the site (MenuWebLinks.tsx) join the ordered list, with a remove button instead of a tick.
 */
import { moveLink, pagesOffMenu, relabelLink, setInMenu } from '../model/menu';
import { labelProblem, MAX_LINKS, menuEntries, type MenuEntry, type Site, type SitePage } from '../model/site';
import { Icon } from './icons';
import { AddWebLink, WebLinkRow } from './MenuWebLinks';

export interface MenuChecklistProps {
  site: Site;
  pages: readonly SitePage[];
  onSite(update: (site: Site) => Site, coalesce?: string): void;
}

interface TickProps extends MenuChecklistProps {
  page: string;
  title: string;
  on: boolean;
  disabled?: boolean;
}

function Tick({ page, title, on, disabled, pages, onSite }: TickProps) {
  const name = title || 'Untitled';
  return (
    <input
      type="checkbox" className="menu-tick" checked={on} disabled={disabled} data-testid="menu-tick" data-page={page}
      aria-label={on ? `${name}: in the menu` : `${name}: not in the menu`} title={on ? `Take “${name}” out of the menu` : `Put “${name}” in the menu`}
      onChange={(e) => onSite((s) => setInMenu(s, pages, page, e.target.checked))}
    />
  );
}

interface RowProps extends MenuChecklistProps {
  entry: MenuEntry;
  index: number;
  count: number;
}

function LinkRow({ entry, index, count, ...props }: RowProps) {
  const { pages, onSite } = props;
  if (entry.url !== undefined) return <WebLinkRow {...props} entry={entry} index={index} count={count} />;
  const n = index + 1;
  const problem = entry.custom !== undefined && entry.custom.trim() !== '' ? labelProblem(entry.custom) : undefined;
  const title = pages.find((p) => p.id === entry.page)?.title ?? '';
  return (
    <li className="menu-row" data-testid="menu-link" data-page={entry.page}>
      <Tick {...props} page={entry.page} title={title} on />
      <div className="menu-row-fields">
        <input
          className="input" aria-label={`Link ${n} label (${title || 'Untitled'})`} data-testid="menu-link-label" placeholder={entry.label}
          value={entry.custom ?? ''} aria-invalid={problem !== undefined}
          onChange={(e) => onSite((s) => relabelLink(s, pages, index, e.target.value), `site:menu-label:${index}`)}
        />
      </div>
      <div className="menu-row-actions">
        <button type="button" className="btn icon-btn" aria-label={`Move link ${n} up`} data-testid="menu-link-up" disabled={index === 0} onClick={() => onSite((s) => moveLink(s, pages, index, -1))}><Icon name="up" size={12} /></button>
        <button type="button" className="btn icon-btn" aria-label={`Move link ${n} down`} data-testid="menu-link-down" disabled={index === count - 1} onClick={() => onSite((s) => moveLink(s, pages, index, 1))}><Icon name="down" size={12} /></button>
      </div>
      {problem && <span className="hint warn" data-testid="menu-link-warn">{`${problem} The menu shows “${entry.label}” until it fits.`}</span>}
    </li>
  );
}

function OffList({ off, full, ...props }: MenuChecklistProps & { off: readonly SitePage[]; full: boolean }) {
  if (off.length === 0) return <p className="hint" data-testid="menu-add-hint">Every page is in the menu.</p>;
  return (
    <>
      <ul className="menu-rows" data-testid="menu-off">
        {off.map((p) => (
          <li key={p.id} className="menu-row menu-row-off" data-testid="menu-page-off" data-page={p.id}>
            <label className="menu-off-label">
              <Tick {...props} page={p.id} title={p.title} on={false} disabled={full} />
              <span>{p.title || 'Untitled'}</span>
            </label>
          </li>
        ))}
      </ul>
      {full && <span className="hint" data-testid="menu-add-hint">{`A menu bar holds at most ${MAX_LINKS} links: untick one to add another.`}</span>}
    </>
  );
}

export function MenuChecklist(props: MenuChecklistProps) {
  const { site, pages } = props;
  const entries = menuEntries(site, pages);
  const on = new Set(entries.map((e) => e.page));
  const off = pages.filter((p) => !on.has(p.id));
  const full = pagesOffMenu(site, pages).length === 0 && off.length > 0;
  const help = site.menu
    ? 'Tick the pages for your menu, then reorder or rename them. New pages stay unticked until you tick them.'
    : 'The menu follows your pages: tick or untick a page, reorder or rename its link. New pages join it until you change the order or a label.';
  return (
    <div className="menu-list" data-testid="menu-list">
      <p className="section-help">{help}</p>
      {entries.length === 0
        ? <p className="hint" data-testid="menu-empty">No links: the menu bar shows only the site name.</p>
        : <ol className="menu-rows" data-testid="site-links">{entries.map((entry, i) => <LinkRow key={`${i}-${entry.page}`} {...props} entry={entry} index={i} count={entries.length} />)}</ol>}
      <OffList {...props} off={off} full={full} />
      <AddWebLink pages={pages} onSite={props.onSite} count={entries.length} />
    </div>
  );
}
