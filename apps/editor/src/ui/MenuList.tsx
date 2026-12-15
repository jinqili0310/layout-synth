/**
 * The menu's links as an editable list (Block tab of the menu bar, and All pages): a label and a page for each
 * link, moved up or down or removed, and "+ Add link" for a page not in the menu yet. Labels follow the solver's
 * label rules (SPEC 2.5): one that breaks them is flagged, and the page title is shown until it is fixed.
 */
import { addLink, moveLink, pagesOffMenu, relabelLink, removeLink, retargetLink } from '../model/menu';
import { labelProblem, MAX_LINKS, menuEntries, type MenuEntry, type Site, type SitePage } from '../model/site';
import { Icon } from './icons';

export interface MenuListProps {
  site: Site;
  pages: readonly SitePage[];
  onSite(update: (site: Site) => Site, coalesce?: string): void;
}

interface RowProps extends MenuListProps {
  entry: MenuEntry;
  index: number;
  count: number;
  /** Pages this link can go to instead: those not in the menu. */
  others: readonly SitePage[];
}

function LinkRow({ entry, index, count, others, pages, onSite }: RowProps) {
  const n = index + 1;
  const problem = entry.custom !== undefined && entry.custom.trim() !== '' ? labelProblem(entry.custom) : undefined;
  const title = pages.find((p) => p.id === entry.page)?.title ?? '';
  return (
    <li className="menu-row" data-testid="menu-link" data-page={entry.page}>
      <div className="menu-row-fields">
        <input
          className="input" aria-label={`Link ${n} label`} data-testid="menu-link-label" placeholder={entry.label}
          value={entry.custom ?? ''} aria-invalid={problem !== undefined}
          onChange={(e) => onSite((s) => relabelLink(s, pages, index, e.target.value), `site:menu-label:${index}`)}
        />
        <select className="input" aria-label={`Link ${n} page`} data-testid="menu-link-page" value={entry.page} onChange={(e) => onSite((s) => retargetLink(s, pages, index, e.target.value))}>
          <option value={entry.page}>{title || 'Untitled'}</option>
          {others.map((p) => <option key={p.id} value={p.id}>{p.title || 'Untitled'}</option>)}
        </select>
      </div>
      <div className="menu-row-actions">
        <button type="button" className="btn icon-btn" aria-label={`Move link ${n} up`} data-testid="menu-link-up" disabled={index === 0} onClick={() => onSite((s) => moveLink(s, pages, index, -1))}><Icon name="up" size={12} /></button>
        <button type="button" className="btn icon-btn" aria-label={`Move link ${n} down`} data-testid="menu-link-down" disabled={index === count - 1} onClick={() => onSite((s) => moveLink(s, pages, index, 1))}><Icon name="down" size={12} /></button>
        <button type="button" className="btn icon-btn" aria-label={`Remove link ${n}`} data-testid="menu-link-remove" onClick={() => onSite((s) => removeLink(s, pages, index))}>×</button>
      </div>
      {problem && <span className="hint warn" data-testid="menu-link-warn">{`${problem} The menu shows “${entry.label}” until it fits.`}</span>}
    </li>
  );
}

/** A choice of the pages not in the menu; picking one adds its link at the end. */
export function AddLinkSelect({ site, pages, onSite, className, testId, label }: MenuListProps & { className: string; testId: string; label: string }) {
  const off = pagesOffMenu(site, pages);
  return (
    <select className={className} aria-label={label} title={label} data-testid={testId} value="" disabled={off.length === 0} onChange={(e) => e.target.value && onSite((s) => addLink(s, pages, e.target.value))}>
      <option value="" disabled>{label}</option>
      {off.map((p) => <option key={p.id} value={p.id}>{p.title || 'Untitled'}</option>)}
    </select>
  );
}

function addHint(count: number, off: number): string | undefined {
  if (count >= MAX_LINKS) return `A menu bar holds at most ${MAX_LINKS} links: remove one to add another.`;
  return off === 0 ? 'Every page is in the menu.' : undefined;
}

export function MenuList(props: MenuListProps) {
  const entries = menuEntries(props.site, props.pages);
  const on = new Set(entries.map((e) => e.page));
  const others = props.pages.filter((p) => !on.has(p.id));
  const hint = addHint(entries.length, others.length);
  return (
    <div className="menu-list" data-testid="menu-list">
      <p className="section-help">{props.site.menu ? 'Your menu: add, remove, reorder or rename its links. New pages stay out until you add them.' : 'Links follow your pages until you change them here: add, rename or delete a page and the menu changes with it.'}</p>
      {entries.length === 0 ? <p className="hint" data-testid="menu-empty">No links: the menu bar shows only the site name.</p> : (
        <ol className="menu-rows" data-testid="site-links">
          {entries.map((entry, i) => <LinkRow key={`${i}-${entry.page}`} {...props} entry={entry} index={i} count={entries.length} others={others} />)}
        </ol>
      )}
      <AddLinkSelect {...props} className="input" testId="menu-add" label="+ Add link" />
      {hint && <span className="hint" data-testid="menu-add-hint">{hint}</span>}
    </div>
  );
}
