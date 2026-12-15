/** The left sidebar: the site's name and pages, and "On this page", the open page's sections and blocks (OutlineTree.tsx). */
import type { ReactNode } from 'react';
import type { PageSummary } from '../model/storage';
import { Icon } from './icons';
import { OutlineTree, type OutlineTreeProps } from './OutlineTree';

export interface SidebarProps {
  siteName: string;
  onAllPages(): void;
  pages: readonly PageSummary[];
  currentId: string;
  title: string;
  outline: OutlineTreeProps;
  onOpen(id: string): void;
  onNew(): void;
  /** Shown under the outline ("First steps"). */
  footer?: ReactNode;
}

function PageList({ pages, currentId, title, onOpen, onNew, onAllPages }: Pick<SidebarProps, 'pages' | 'currentId' | 'title' | 'onOpen' | 'onNew' | 'onAllPages'>) {
  const listed = pages.some((p) => p.id === currentId) ? pages : [...pages, { id: currentId, title, blocks: 0 }];
  return (
    <section className="side-section">
      <div className="side-head">
        <span>{listed.length === 1 ? '1 page' : `${listed.length} pages`}</span>
        <button type="button" className="tool small text" data-testid="all-pages-open" title="All pages and the site's settings" onClick={onAllPages}>All pages</button>
        <button type="button" className="tool small" aria-label="New page" title="New page" onClick={onNew}><Icon name="plus" size={14} /></button>
      </div>
      <ul className="page-list">
        {listed.map((p) => (
          <li key={p.id}>
            <button type="button" className={p.id === currentId ? 'page-item on' : 'page-item'} data-testid="page-item" aria-current={p.id === currentId ? 'page' : undefined} onClick={() => onOpen(p.id)}>
              <Icon name={p === listed[0] ? 'home' : 'page'} size={14} />
              <span className="ellipsis">{(p.id === currentId ? title : p.title) || 'Untitled'}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Sidebar(props: SidebarProps) {
  return (
    <aside className="sidebar" data-testid="sidebar">
      <div className="site-name" data-testid="site-name"><span className="brand-mark" aria-hidden="true" /><span className="ellipsis">{props.siteName}</span></div>
      <PageList pages={props.pages} currentId={props.currentId} title={props.title} onOpen={props.onOpen} onNew={props.onNew} onAllPages={props.onAllPages} />
      <OutlineTree {...props.outline} />
      {props.footer}
    </aside>
  );
}
