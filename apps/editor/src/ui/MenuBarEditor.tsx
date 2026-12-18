/**
 * The menu bar's links edited beside the bar on the canvas (R58; docs/editor/site.md "Editing the menu"): selecting
 * the bar opens a small editor just below it, clear of the selection's tab and "+" buttons. It is the same ordered
 * list as the Site panel's (MenuLinks.tsx): drag a link's handle (or press ↑ or ↓ on it) to reorder, click a label to
 * rename it in place (Enter keeps it, Escape drops it), × to remove, and "Add link" for a page not in the menu yet or a
 * web address. Every edit is one undo step. Closed with its × or Escape; clicking the bar opens it again.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { dropLink, moveLinkTo, relabelLink } from '../model/menu';
import { labelProblem, menuEntries, SITE_TOP, type MenuEntry } from '../model/site';
import { Icon } from './icons';
import { AddMenuLink, DragHandle, labelWarn, type MenuLinksProps } from './MenuLinkParts';
import type { ScreenRect } from './SelectionChrome';
import { useDragList, type DragList } from './useDragList';

/** The editor's width, and its gap below the bar: past the bar's bottom "+" (canvas.css `.plus-bottom`). */
const WIDTH = 280;
const GAP = 24;
const EDGE = 8;

export interface MenuBarEditorProps extends MenuLinksProps {
  rect: ScreenRect;
}

/** Keys the editor keeps from the canvas's shortcuts: Delete must not remove the bar, nor Escape deselect it. */
const OWN_KEYS = new Set(['Escape', 'Delete', 'Backspace', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

interface RowProps extends MenuLinksProps {
  entry: MenuEntry;
  index: number;
  drag: DragList;
}

function LabelField({ entry, index, pages, onSite, onDone }: Omit<RowProps, 'drag' | 'site'> & { onDone(): void }) {
  const [draft, setDraft] = useState(entry.custom ?? entry.label);
  const finished = useRef(false);
  const problem = draft.trim() === '' ? undefined : labelProblem(draft);
  const finish = (keep: boolean): void => {
    if (finished.current) return;
    finished.current = true;
    if (keep && draft !== (entry.custom ?? entry.label)) onSite((s) => relabelLink(s, pages, index, draft));
    onDone();
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Enter') finish(true);
    else if (e.key === 'Escape') finish(false);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <>
      <input
        className="input menu-editor-input" aria-label={`Link ${index + 1} label`} data-testid="menu-editor-input" autoFocus
        value={draft} aria-invalid={problem !== undefined} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} onBlur={() => finish(true)}
      />
      {problem && <span className="hint warn menu-editor-warn" data-testid="menu-editor-warn">{problem}</span>}
    </>
  );
}

function BarRow(props: RowProps) {
  const { entry, index, pages, onSite, drag } = props;
  const [renaming, setRenaming] = useState(false);
  const warn = labelWarn(entry);
  return (
    <li className={`menu-editor-link${drag.dragging === index ? ' dragging' : ''}`} data-testid="menu-editor-link" data-web={entry.url !== undefined ? 'true' : undefined}>
      <DragHandle drag={drag} index={index} name={entry.label} />
      {renaming ? <LabelField {...props} onDone={() => setRenaming(false)} /> : (
        <button type="button" className="menu-editor-label" data-testid="menu-editor-label" title={warn ?? 'Rename'} onClick={() => setRenaming(true)}>
          {entry.label}
        </button>
      )}
      {entry.url !== undefined && !renaming && <span className="menu-editor-web" role="img" aria-label="A web address" title={entry.url}>↗</span>}
      {!renaming && (
        <button type="button" className="item-action remove" aria-label={`Remove ${entry.label} from the menu`} title={`Remove “${entry.label}”`} data-testid="menu-editor-remove" onClick={() => onSite((s) => dropLink(s, pages, index))}>
          <Icon name="close" size={12} />
        </button>
      )}
    </li>
  );
}

/** Opens again when the bar itself is pressed, after the editor was closed. */
function useReopen(close: (closed: boolean) => void): void {
  useEffect(() => {
    const down = (e: PointerEvent): void => {
      if (e.target instanceof Element && e.target.closest(`[data-testid=page] .lp-box[data-block="${SITE_TOP}"]`)) close(false);
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [close]);
}

export function MenuBarEditor(props: MenuBarEditorProps) {
  const { rect, site, pages, onSite } = props;
  const [closed, setClosed] = useState(false);
  useReopen(setClosed);
  const entries = menuEntries(site, pages);
  const drag = useDragList(entries.length, (from, to) => onSite((s) => moveLinkTo(s, pages, from, to)));
  if (closed) return null;
  const left = Math.max(EDGE, rect.left + rect.width - WIDTH);
  const onKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (!OWN_KEYS.has(e.key)) return;
    e.stopPropagation();
    if (e.key === 'Escape') setClosed(true);
  };
  return (
    <div
      className="chrome menu-editor" role="dialog" aria-label="Menu links" data-testid="menu-editor"
      style={{ left, top: rect.top + rect.height + GAP, width: WIDTH }}
      onMouseDown={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} onKeyDown={onKey}
    >
      <div className="menu-editor-head">
        <span>Menu links</span>
        <button type="button" className="item-action" aria-label="Close the menu editor" title="Close" data-testid="menu-editor-close" onClick={() => setClosed(true)}>
          <Icon name="close" size={12} />
        </button>
      </div>
      {entries.length === 0 ? <p className="hint">No links: the menu bar shows only the site name.</p> : (
        <ol className="menu-editor-list" ref={drag.listRef}>
          {drag.order.map((i) => {
            const entry = entries[i];
            return entry && <BarRow key={i} {...props} entry={entry} index={i} drag={drag} />;
          })}
        </ol>
      )}
      <AddMenuLink site={site} pages={pages} onSite={onSite} testId="menu-editor-add" />
    </div>
  );
}
