/**
 * The menu bar's links in the Site panel (R58; docs/editor/site.md "Editing the menu"): one ordered list of page links
 * and web links, the same list the menu bar's editor on the canvas edits (MenuBarEditor.tsx). Each row is the link's
 * label with a drag handle (dragged, or moved with ↑ and ↓ once focused) and a remove button; it opens to the label
 * (empty is the page's title) and where the link goes: another page not in the menu yet, or a web address. "Add link"
 * picks a page or a web address. Labels follow the solver's label rules (SPEC 2.5), and the menu holds at most MAX_LINKS.
 */
import { validUrl } from '../model/buttonLinks';
import { dropLink, moveLinkTo, pagesOffMenu, relabelLink, retargetLink, retargetWeb, setWebUrl } from '../model/menu';
import { menuEntries, type MenuEntry, type SitePage } from '../model/site';
import { afterRemove, ItemAction, ItemRow, useOpenItem } from './ItemRows';
import { AddMenuLink, DragHandle, labelWarn, linkDetail, urlWarn, type MenuLinksProps } from './MenuLinkParts';
import { movedOrder, useDragList, type DragList } from './useDragList';

interface RowProps extends MenuLinksProps {
  entry: MenuEntry;
  index: number;
  others: readonly SitePage[];
  drag: DragList;
  open: boolean;
  onToggle(): void;
  onRemoved(): void;
}

function Destination({ entry, index, others, pages, onSite }: Omit<RowProps, 'drag' | 'open' | 'onToggle' | 'onRemoved' | 'site'>) {
  const web = entry.url !== undefined;
  const title = pages.find((p) => p.id === entry.page)?.title || 'Untitled';
  const pick = (value: string): void => onSite((s) => (value === 'web' ? retargetWeb(s, pages, index, '') : retargetLink(s, pages, index, value)));
  return (
    <>
      <label className="field-label">Goes to
        <select className="input" aria-label={`Link ${index + 1} goes to`} data-testid="menu-link-dest" value={web ? 'web' : entry.page} onChange={(e) => pick(e.target.value)}>
          {!web && <option value={entry.page}>{title}</option>}
          {others.map((p) => <option key={p.id} value={p.id}>{p.title || 'Untitled'}</option>)}
          <option value="web">A web address</option>
        </select>
      </label>
      {web && (
        <label className="field-label">Web address
          <input
            className="input" type="url" aria-label={`Link ${index + 1} web address`} data-testid="menu-link-url" placeholder="https://"
            value={entry.url} aria-invalid={!validUrl(entry.url ?? '')}
            onChange={(e) => onSite((s) => setWebUrl(s, pages, index, e.target.value), `site:menu-url:${index}`)}
          />
        </label>
      )}
    </>
  );
}

function LinkRow(props: RowProps) {
  const { entry, index, pages, onSite, drag, open, onToggle, onRemoved } = props;
  const n = index + 1;
  const warn = urlWarn(entry) ?? labelWarn(entry);
  const placeholder = entry.url !== undefined ? 'Label' : pages.find((p) => p.id === entry.page)?.title || 'Untitled';
  const actions = <ItemAction icon="close" label={`Remove link ${n} (${entry.label})`} testId="menu-link-remove" onClick={() => { onSite((s) => dropLink(s, pages, index)); onRemoved(); }} />;
  return (
    <ItemRow
      testId="menu-link" className={drag.dragging === index ? 'dragging' : undefined} data={entry.url !== undefined ? { page: entry.page, web: 'true' } : { page: entry.page }}
      title={entry.label} detail={linkDetail(entry, pages)} warn={warn} open={open} onToggle={onToggle} actions={actions}
      handle={<DragHandle drag={drag} index={index} name={entry.label} />}
    >
      <label className="field-label">Label
        <input
          className="input" aria-label={`Link ${n} label`} data-testid="menu-link-label" placeholder={placeholder}
          value={entry.custom ?? ''} aria-invalid={labelWarn(entry) !== undefined}
          onChange={(e) => onSite((s) => relabelLink(s, pages, index, e.target.value), `site:menu-label:${index}`)}
        />
      </label>
      <Destination {...props} />
      {urlWarn(entry) && <span className="hint warn" data-testid="menu-url-warn">{urlWarn(entry)}</span>}
      {labelWarn(entry) && <span className="hint warn" data-testid="menu-link-warn">{labelWarn(entry)}</span>}
    </ItemRow>
  );
}

export function MenuLinks(props: MenuLinksProps) {
  const { site, pages, onSite } = props;
  const entries = menuEntries(site, pages);
  const others = pagesOffMenu(site, pages);
  const open = useOpenItem<number>('menu');
  const drag = useDragList(entries.length, (from, to) => {
    onSite((s) => moveLinkTo(s, pages, from, to));
    if (open.open !== null) open.show(movedOrder(entries.length, from, to).indexOf(open.open));
  });
  return (
    <div className="menu-list" data-testid="menu-list">
      <p className="section-help">Menu links: drag ⠿ to reorder, open one to rename it or change where it goes. Or click the menu bar on the page.</p>
      {entries.length === 0 ? <p className="hint" data-testid="menu-empty">No links: the menu bar shows only the site name.</p> : (
        <ol className="item-list" data-testid="site-links" ref={drag.listRef}>
          {drag.order.map((i) => {
            const entry = entries[i];
            if (!entry) return null;
            return (
              <LinkRow
                key={i} {...props} entry={entry} index={i} others={others} drag={drag}
                open={open.open === i} onToggle={() => open.toggle(i)} onRemoved={() => open.show(afterRemove(open.open, i))}
              />
            );
          })}
        </ol>
      )}
      <AddMenuLink {...props} testId="menu-add" />
    </div>
  );
}
