/**
 * The parts the menu's two link editors share (R58; docs/editor/site.md "Editing the menu"): the Site panel's list
 * (MenuLinks.tsx) and the editor beside the menu bar on the canvas (MenuBarEditor.tsx). A row's drag handle, what a
 * link goes to and why it needs fixing, and "Add link" with its destination: a page not in the menu yet, picked and
 * added at once, or a web address with a label, added once the address is valid. The menu holds at most MAX_LINKS.
 */
import { useState } from 'react';
import { validUrl } from '../model/buttonLinks';
import { addPageLink, addWebLink, pagesOffMenu } from '../model/menu';
import { labelProblem, MAX_LINKS, menuEntries, type MenuEntry, type Site, type SitePage } from '../model/site';
import { Icon } from './icons';
import { ItemAdd } from './ItemRows';
import type { DragList } from './useDragList';

export interface MenuLinksProps {
  site: Site;
  pages: readonly SitePage[];
  onSite(update: (site: Site) => Site, coalesce?: string): void;
}

export const URL_HINT = 'Use a full web address starting with https://, such as https://www.instagram.com/yourshop.';
export const FULL_HINT = `A menu bar holds at most ${MAX_LINKS} links: remove one to add another.`;

/** Where a link goes, in words. */
export function linkDetail(entry: MenuEntry, pages: readonly SitePage[]): string {
  if (entry.url !== undefined) return entry.url.trim() === '' ? 'No web address yet' : `→ ${entry.url}`;
  return `→ ${pages.find((p) => p.id === entry.page)?.title || 'Untitled'} page`;
}

/** Why a link needs fixing: its web address, then its label; undefined when it is fine. */
export function urlWarn(entry: MenuEntry): string | undefined {
  return entry.url !== undefined && !validUrl(entry.url) ? `This web address is not valid, so the link goes nowhere. ${URL_HINT}` : undefined;
}

export function labelWarn(entry: MenuEntry): string | undefined {
  const problem = entry.custom !== undefined && entry.custom.trim() !== '' ? labelProblem(entry.custom) : undefined;
  return problem && `${problem} The menu shows “${entry.label}” until it fits.`;
}

interface HandleProps {
  drag: DragList;
  index: number;
  name: string;
}

/** A row's drag handle: dragged with the pointer, or moved with ↑ and ↓ once focused. */
export function DragHandle({ drag, index, name }: HandleProps) {
  const label = `Move “${name}”: drag, or press ↑ or ↓`;
  return (
    <button type="button" className="drag-handle" aria-label={label} title={label} data-testid="menu-link-handle" {...drag.handleProps(index)}>
      <Icon name="grip" size={14} />
    </button>
  );
}

interface WebFormProps extends MenuLinksProps {
  testId: string;
  onDone(): void;
}

function WebFields({ pages, onSite, testId, onDone }: WebFormProps) {
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const ok = validUrl(url);
  const add = (): void => {
    onSite((s) => addWebLink(s, pages, url, label));
    onDone();
  };
  return (
    <>
      <input className="input" aria-label="Web link label" data-testid={`${testId}-label`} placeholder="Label, such as Instagram" value={label} onChange={(e) => setLabel(e.target.value)} />
      <input className="input" type="url" aria-label="Web link address" data-testid={`${testId}-url`} placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ok && add()} />
      {url.trim() !== '' && !ok && <span className="hint warn" data-testid={`${testId}-warn`}>{URL_HINT}</span>}
      <button type="button" className="btn primary" data-testid={`${testId}-submit`} disabled={!ok} onClick={add}>Add web link</button>
    </>
  );
}

/** "Add link": closed, a button; open, the destination and, for a web address, its label and address. */
export function AddMenuLink(props: MenuLinksProps & { testId: string }) {
  const { site, pages, onSite, testId } = props;
  const [open, setOpen] = useState(false);
  const [web, setWeb] = useState(false);
  const full = menuEntries(site, pages).length >= MAX_LINKS;
  const off = pagesOffMenu(site, pages);
  const done = (): void => {
    setOpen(false);
    setWeb(false);
  };
  if (!open || full) {
    return (
      <ItemAdd>
        <button type="button" className="btn" data-testid={testId} disabled={full} onClick={() => setOpen(true)}><Icon name="plus" size={12} /> Add link</button>
        {full && <span className="hint" data-testid={`${testId}-hint`}>{FULL_HINT}</span>}
      </ItemAdd>
    );
  }
  const pick = (value: string): void => {
    if (value === 'web') setWeb(true);
    else if (value) {
      onSite((s) => addPageLink(s, pages, value));
      done();
    }
  };
  return (
    <ItemAdd>
      <div className="menu-add" data-testid={`${testId}-form`}>
        <label className="field-label">Add a link to
          <select className="input" data-testid={`${testId}-dest`} value={web ? 'web' : ''} onChange={(e) => pick(e.target.value)}>
            <option value="" disabled>Choose a page or a web address</option>
            {off.map((p) => <option key={p.id} value={p.id}>{p.title || 'Untitled'}</option>)}
            <option value="web">A web address…</option>
          </select>
        </label>
        {web && <WebFields {...props} testId={testId} onDone={done} />}
        <button type="button" className="btn ghost" data-testid={`${testId}-cancel`} onClick={done}>Cancel</button>
      </div>
    </ItemAdd>
  );
}
