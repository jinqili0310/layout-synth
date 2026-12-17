/**
 * The menu bar's links to web addresses outside the site (docs/editor/site.md; model/webLinks.ts): a row per web link
 * in the menu's ordered list, with its label, its https address (flagged until it is valid) and a remove button; and
 * a form below the list that adds one at the end while the menu has room.
 */
import { useState } from 'react';
import { validUrl } from '../model/buttonLinks';
import { addWebLink, moveLink, relabelLink, removeLink, setWebUrl } from '../model/menu';
import { labelProblem, MAX_LINKS, type MenuEntry, type Site, type SitePage } from '../model/site';
import { Icon } from './icons';

export interface WebLinkProps {
  site: Site;
  pages: readonly SitePage[];
  onSite(update: (site: Site) => Site, coalesce?: string): void;
}

export const URL_HINT = 'Use a full web address starting with https://, such as https://www.instagram.com/yourshop.';

interface WebRowProps extends WebLinkProps {
  entry: MenuEntry;
  index: number;
  count: number;
}

export function WebLinkRow({ entry, index, count, pages, onSite }: WebRowProps) {
  const n = index + 1;
  const url = entry.url ?? '';
  const labelBad = entry.custom !== undefined && entry.custom.trim() !== '' ? labelProblem(entry.custom) : undefined;
  const urlBad = !validUrl(url);
  return (
    <li className="menu-row" data-testid="menu-link" data-web="true">
      <span className="menu-web-mark" aria-hidden="true"><Icon name="forward" size={12} /></span>
      <div className="menu-row-fields">
        <input
          className="input" aria-label={`Link ${n} label (web link)`} data-testid="menu-link-label" placeholder={entry.label}
          value={entry.custom ?? ''} aria-invalid={labelBad !== undefined}
          onChange={(e) => onSite((s) => relabelLink(s, pages, index, e.target.value), `site:menu-label:${index}`)}
        />
        <input
          className="input" type="url" aria-label={`Link ${n} web address`} data-testid="menu-link-url" value={url} aria-invalid={urlBad}
          onChange={(e) => onSite((s) => setWebUrl(s, pages, index, e.target.value), `site:menu-url:${index}`)}
        />
      </div>
      <div className="menu-row-actions">
        <button type="button" className="btn icon-btn" aria-label={`Move link ${n} up`} data-testid="menu-link-up" disabled={index === 0} onClick={() => onSite((s) => moveLink(s, pages, index, -1))}><Icon name="up" size={12} /></button>
        <button type="button" className="btn icon-btn" aria-label={`Move link ${n} down`} data-testid="menu-link-down" disabled={index === count - 1} onClick={() => onSite((s) => moveLink(s, pages, index, 1))}><Icon name="down" size={12} /></button>
        <button type="button" className="btn icon-btn" aria-label={`Remove link ${n}`} data-testid="menu-link-remove" onClick={() => onSite((s) => removeLink(s, pages, index))}><Icon name="trash" size={12} /></button>
      </div>
      {urlBad && <span className="hint warn" data-testid="menu-url-warn">{`This web address is not valid, so the link goes nowhere. ${URL_HINT}`}</span>}
      {labelBad && <span className="hint warn" data-testid="menu-link-warn">{`${labelBad} The menu shows “${entry.label}” until it fits.`}</span>}
    </li>
  );
}

export function AddWebLink({ pages, onSite, count }: Omit<WebLinkProps, 'site'> & { count: number }) {
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const full = count >= MAX_LINKS;
  const ok = validUrl(url);
  const add = () => {
    onSite((s) => addWebLink(s, pages, url, label));
    setLabel('');
    setUrl('');
  };
  return (
    <form className="menu-web-add" data-testid="menu-web-add" onSubmit={(e) => { e.preventDefault(); if (ok && !full) add(); }}>
      <span className="field-label" id="menu-web-add-title">Add a web link</span>
      <input className="input" aria-label="Web link label" data-testid="menu-web-label" placeholder="Label, such as Instagram" value={label} onChange={(e) => setLabel(e.target.value)} />
      <input className="input" type="url" aria-label="Web link address" data-testid="menu-web-url" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
      <button type="submit" className="btn" data-testid="menu-web-submit" disabled={!ok || full}>Add</button>
      {full && <span className="hint" data-testid="menu-web-full">{`A menu bar holds at most ${MAX_LINKS} links: remove one to add another.`}</span>}
      {!full && url.trim() !== '' && !ok && <span className="hint warn" data-testid="menu-web-warn">{URL_HINT}</span>}
    </form>
  );
}
