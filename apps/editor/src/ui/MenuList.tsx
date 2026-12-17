/**
 * A list of the site's page links as an editable list: the footer's Help column (the menu's links are a checklist
 * of the pages, MenuChecklist.tsx; the canvas "+" on the menu bar adds one with AddLinkSelect). Each link is a
 * summary row (R51, ItemRows.tsx) that opens to its label and page; moved up or down or removed, and "+ Add link"
 * for a page not in the list yet. Labels follow the solver's label rules (SPEC 2.5): one that breaks them is flagged,
 * and the page title is shown until it is fixed. `menu-*` and `help-*` name the two lists' controls.
 */
import { addHelp, moveHelp, pagesOffHelp, relabelHelp, removeHelp, retargetHelp } from '../model/footerLinks';
import { addLink, moveLink, pagesOffMenu, relabelLink, removeLink, retargetLink } from '../model/menu';
import { helpEntries, labelProblem, MAX_LINKS, menuEntries, type MenuEntry, type Site, type SitePage } from '../model/site';
import { ItemAction, ItemAdd, ItemRow, useOpenItem } from './ItemRows';

export interface MenuListProps {
  site: Site;
  pages: readonly SitePage[];
  onSite(update: (site: Site) => Site, coalesce?: string): void;
}

type Pages = readonly SitePage[];

/** One list's model and words. */
interface LinkOps {
  id: 'menu' | 'help';
  entries(site: Site, pages: Pages): MenuEntry[];
  off(site: Site, pages: Pages): SitePage[];
  add(site: Site, pages: Pages, page: string): Site;
  remove(site: Site, pages: Pages, index: number): Site;
  move(site: Site, pages: Pages, index: number, delta: number): Site;
  relabel(site: Site, pages: Pages, index: number, label: string): Site;
  retarget(site: Site, pages: Pages, index: number, page: string): Site;
  shows: string;
  full: string;
  everyPage: string;
  empty: string;
}

const MENU: LinkOps = {
  id: 'menu', entries: menuEntries, off: pagesOffMenu, add: addLink, remove: removeLink, move: moveLink, relabel: relabelLink, retarget: retargetLink,
  shows: 'The menu', full: `A menu bar holds at most ${MAX_LINKS} links: remove one to add another.`, everyPage: 'Every page is in the menu.',
  empty: 'No links: the menu bar shows only the site name.',
};

const HELP: LinkOps = {
  id: 'help', entries: helpEntries, off: pagesOffHelp, add: addHelp, remove: removeHelp, move: moveHelp, relabel: relabelHelp, retarget: retargetHelp,
  shows: 'The footer', full: `The Help column holds at most ${MAX_LINKS} links: remove one to add another.`, everyPage: 'Every page is in the Help column.',
  empty: 'No Help links: the footer shows no Help column.',
};

interface RowProps extends MenuListProps {
  ops: LinkOps;
  entry: MenuEntry;
  index: number;
  count: number;
  /** Pages this link can go to instead: those not in the list. */
  others: readonly SitePage[];
  open: boolean;
  onToggle(): void;
  onRemoved(): void;
}

function LinkRow({ ops, entry, index, count, others, pages, onSite, open, onToggle, onRemoved }: RowProps) {
  const t = ops.id;
  const n = index + 1;
  const problem = entry.custom !== undefined && entry.custom.trim() !== '' ? labelProblem(entry.custom) : undefined;
  const title = pages.find((p) => p.id === entry.page)?.title ?? '';
  const warn = problem && `${problem} ${ops.shows} shows “${entry.label}” until it fits.`;
  const actions = (
    <>
      <ItemAction icon="up" label={`Move link ${n} up`} testId={`${t}-link-up`} disabled={index === 0} onClick={() => onSite((s) => ops.move(s, pages, index, -1))} />
      <ItemAction icon="down" label={`Move link ${n} down`} testId={`${t}-link-down`} disabled={index === count - 1} onClick={() => onSite((s) => ops.move(s, pages, index, 1))} />
      <ItemAction icon="close" label={`Remove link ${n} (${entry.label})`} testId={`${t}-link-remove`} onClick={() => { onSite((s) => ops.remove(s, pages, index)); onRemoved(); }} />
    </>
  );
  return (
    <ItemRow testId={`${t}-link`} data={{ page: entry.page }} title={entry.label} detail={`→ ${title || 'Untitled'} page`} warn={warn} open={open} onToggle={onToggle} actions={actions}>
      <label className="field-label">Label
        <input
          className="input" aria-label={`Link ${n} label`} data-testid={`${t}-link-label`} placeholder={title || 'Untitled'}
          value={entry.custom ?? ''} aria-invalid={problem !== undefined}
          onChange={(e) => onSite((s) => ops.relabel(s, pages, index, e.target.value), `site:${t}-label:${index}`)}
        />
      </label>
      <label className="field-label">Links to
        <select className="input" aria-label={`Link ${n} page`} data-testid={`${t}-link-page`} value={entry.page} onChange={(e) => onSite((s) => ops.retarget(s, pages, index, e.target.value))}>
          <option value={entry.page}>{title || 'Untitled'}</option>
          {others.map((p) => <option key={p.id} value={p.id}>{p.title || 'Untitled'}</option>)}
        </select>
      </label>
      {warn && <span className="hint warn" data-testid={`${t}-link-warn`}>{warn}</span>}
    </ItemRow>
  );
}

/** A choice of the pages not in the list (the menu, unless `ops` says otherwise); picking one adds its link at the end. */
export function AddLinkSelect({ site, pages, onSite, className, testId, label, ops = MENU, onAdded }: MenuListProps & { className: string; testId: string; label: string; ops?: LinkOps; onAdded?(page: string): void }) {
  const off = ops.off(site, pages);
  const add = (page: string): void => {
    if (!page) return;
    onSite((s) => ops.add(s, pages, page));
    onAdded?.(page);
  };
  return (
    <select className={className} aria-label={label} title={label} data-testid={testId} value="" disabled={off.length === 0} onChange={(e) => add(e.target.value)}>
      <option value="" disabled>{label}</option>
      {off.map((p) => <option key={p.id} value={p.id}>{p.title || 'Untitled'}</option>)}
    </select>
  );
}

function LinkList({ ops, help, ...props }: MenuListProps & { ops: LinkOps; help: string }) {
  const entries = ops.entries(props.site, props.pages);
  const on = new Set(entries.map((e) => e.page));
  const others = props.pages.filter((p) => !on.has(p.id));
  const hint = entries.length >= MAX_LINKS ? ops.full : others.length === 0 ? ops.everyPage : undefined;
  const open = useOpenItem<string>(ops.id);
  const t = ops.id;
  return (
    <div className="menu-list" data-testid={`${t}-list`}>
      <p className="section-help">{help}</p>
      {entries.length === 0 ? <p className="hint" data-testid={`${t}-empty`}>{ops.empty}</p> : (
        <ol className="item-list" data-testid={t === 'menu' ? 'site-links' : 'help-links'}>
          {entries.map((entry, i) => (
            <LinkRow
              key={`${i}-${entry.page}`} {...props} ops={ops} entry={entry} index={i} count={entries.length} others={others}
              open={open.open === entry.page} onToggle={() => open.toggle(entry.page)} onRemoved={() => open.open === entry.page && open.show(null)}
            />
          ))}
        </ol>
      )}
      <ItemAdd>
        <AddLinkSelect {...props} ops={ops} className="input" testId={`${t}-add`} label="+ Add link" onAdded={(page) => open.show(page)} />
        {hint && <span className="hint" data-testid={`${t}-add-hint`}>{hint}</span>}
      </ItemAdd>
    </div>
  );
}

/** The footer's Help column: pages such as FAQ or Contact, edited as the menu is. */
export function HelpList(props: MenuListProps) {
  return <LinkList {...props} ops={HELP} help="Help links: add, remove, reorder or rename them. The Shop column repeats the menu." />;
}
