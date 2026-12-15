/**
 * "All pages": the site at a glance. Its settings (name, top and footer of every page), and a card for each page
 * to open, rename, keep in or leave out of the menu, or delete. The first page is the home page. "Add the test
 * pages" adds any of the pages the tests use (model/testPages.ts) that the site lacks.
 */
import { useEffect } from 'react';
import type { Site, SitePage } from '../model/site';
import type { PageSummary } from '../model/storage';
import { Icon } from './icons';
import { SitePanel } from './SitePanel';

export interface AllPagesProps {
  site: Site;
  pages: readonly SitePage[];
  summaries: readonly PageSummary[];
  currentId: string;
  links: readonly string[];
  onSite(update: (site: Site) => Site, coalesce?: string): void;
  onOpen(id: string): void;
  onRename(id: string, title: string): void;
  onDelete(id: string): void;
  onNew(): void;
  /** How many test pages (model/testPages.ts) the site lacks, and adds them, as one undo step. */
  missingTests: number;
  onAddTests(): void;
  onClose(): void;
}

function toggleHidden(site: Site, id: string, inMenu: boolean): Site {
  const hidden = (site.hidden ?? []).filter((h) => h !== id);
  if (!inMenu) hidden.push(id);
  const next: Site = { ...site, hidden };
  if (hidden.length === 0) delete next.hidden;
  return next;
}

interface CardProps {
  page: SitePage;
  index: number;
  blocks: number | undefined;
  props: AllPagesProps;
}

function PageCard({ page, index, blocks, props }: CardProps) {
  const inMenu = !(props.site.hidden ?? []).includes(page.id);
  const current = page.id === props.currentId;
  return (
    <li className={current ? 'page-card on' : 'page-card'} data-testid="page-card" data-page-id={page.id}>
      <div className="page-card-head">
        <Icon name={index === 0 ? 'home' : 'page'} size={14} />
        {index === 0 && <span className="badge" data-testid="home-badge">Home</span>}
        {current && <span className="badge quiet">Open</span>}
      </div>
      <input className="input" aria-label="Page title" data-testid="page-card-title" value={page.title} onChange={(e) => props.onRename(page.id, e.target.value)} />
      <p className="hint">{blocks === undefined ? 'Not saved yet' : blocks === 1 ? '1 block' : `${blocks} blocks`}</p>
      <label className="check-row">
        <input type="checkbox" data-testid="page-card-menu" checked={inMenu} onChange={(e) => props.onSite((s) => toggleHidden(s, page.id, e.target.checked))} />
        In the menu
      </label>
      <div className="page-card-actions">
        <button type="button" className="btn" data-testid="page-card-open" disabled={current} onClick={() => { props.onOpen(page.id); props.onClose(); }}>Open</button>
        <button type="button" className="btn ghost danger" data-testid="page-card-delete" disabled={props.pages.length < 2} onClick={() => props.onDelete(page.id)}>
          <Icon name="trash" size={13} />Delete
        </button>
      </div>
    </li>
  );
}

export function AllPages(props: AllPagesProps) {
  const { onClose } = props;
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const counts = new Map(props.summaries.map((p) => [p.id, p.blocks]));
  return (
    <div className="all-pages" role="dialog" aria-label="All pages" data-testid="all-pages">
      <div className="all-pages-body">
        <header className="all-pages-head">
          <h2>{props.site.name || 'Your site'}</h2>
          <span className="hint">{props.pages.length === 1 ? '1 page' : `${props.pages.length} pages`}</span>
          <button type="button" className="btn" data-testid="all-pages-new" onClick={props.onNew}><Icon name="plus" size={13} />New page</button>
          <button type="button" className="btn ghost" data-testid="all-pages-add-tests" disabled={props.missingTests === 0} title="The pages the tests use, left out of the menu" onClick={props.onAddTests}>
            {props.missingTests === 0 ? 'Test pages added' : `Add the test pages (${props.missingTests})`}
          </button>
          <button type="button" className="btn ghost" aria-label="Close" data-testid="all-pages-close" onClick={onClose}><Icon name="close" size={14} /></button>
        </header>
        <div className="all-pages-grid">
          <ul className="page-cards">
            {props.pages.map((page, i) => <PageCard key={page.id} page={page} index={i} blocks={counts.get(page.id)} props={props} />)}
          </ul>
          <SitePanel site={props.site} links={props.links} onSite={props.onSite} />
        </div>
      </div>
    </div>
  );
}
