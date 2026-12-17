/** The left sidebar: the site's name and pages, and "On this page", the open page's sections and blocks (OutlineTree.tsx). */
import type { LogoImage } from '../model/logo';
import { markInitial } from '../model/logoMarks';
import { cssFamily } from '../theme/fonts';
import { markColours } from '../theme/markColours';
import { schemeColours, type Pack } from '../theme/packs';
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { PageSummary } from '../model/storage';
import { Icon } from './icons';
import { OutlineTree, type OutlineTreeProps } from './OutlineTree';
import { revealInScroller } from './reveal';
import { usePagesSplit, type PagesSplit } from './pagesSplit';

export interface SidebarProps {
  siteName: string;
  /** The site's uploaded logo, drawn instead of the initial. */
  logo?: LogoImage;
  pack: Pack;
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

function PageItem({ page, home, currentId, title, onOpen }: { page: PageSummary; home: boolean } & Pick<SidebarProps, 'currentId' | 'title' | 'onOpen'>) {
  const on = page.id === currentId;
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (on) revealInScroller(ref.current);
  }, [on]);
  return (
    <li>
      <button ref={ref} type="button" className={on ? 'page-item on' : 'page-item'} data-testid="page-item" data-page-id={page.id} aria-current={on ? 'page' : undefined} onClick={() => onOpen(page.id)}>
        <Icon name={home ? 'home' : 'page'} size={14} />
        <span className="ellipsis" title={(on ? title : page.title) || undefined}>{(on ? title : page.title) || 'Untitled'}</span>
      </button>
    </li>
  );
}

/** The site's pages, Home first. */
function listedPages({ pages, currentId, title }: Pick<SidebarProps, 'pages' | 'currentId' | 'title'>): readonly PageSummary[] {
  return pages.some((p) => p.id === currentId) ? pages : [...pages, { id: currentId, title, blocks: 0 }];
}

function PageList({ currentId, title, onOpen, onNew, onAllPages, listed, style }: Pick<SidebarProps, 'currentId' | 'title' | 'onOpen' | 'onNew' | 'onAllPages'> & { listed: readonly PageSummary[]; style: CSSProperties | undefined }) {
  const item = (p: PageSummary) => <PageItem key={p.id} page={p} home={p === listed[0]} currentId={currentId} title={title} onOpen={onOpen} />;
  return (
    <section className="side-section pages" style={style}>
      <div className="side-head">
        <span>{listed.length === 1 ? '1 page' : `${listed.length} pages`}</span>
        <button type="button" className="tool small text" data-testid="all-pages-open" title="All pages and the site's settings" onClick={onAllPages}>All pages</button>
        <button type="button" className="tool small" aria-label="New page" title="New page" onClick={onNew}><Icon name="plus" size={14} /></button>
      </div>
      <ul id="page-list" className="page-list side-scroll">{listed.map(item)}</ul>
    </section>
  );
}

/** The divider under the page list (R31, pagesSplit.ts): drag it, or focus it and use the arrow, Page, Home and End keys; a double-click or Enter resets it. */
function PagesDivider({ split }: { split: PagesSplit }) {
  const { bounds } = split;
  return (
    <div
      className="side-split" data-testid="pages-split" role="separator" aria-orientation="horizontal" tabIndex={0}
      aria-label="Page list height" aria-controls="page-list" title="Drag to resize the page list; double-click to reset"
      aria-valuemin={bounds?.min} aria-valuemax={bounds?.max} aria-valuenow={bounds?.now}
      onPointerDown={split.onPointerDown} onKeyDown={split.onKeyDown} onDoubleClick={split.reset}
    />
  );
}

/** The site's brand mark (model/logo.ts): the uploaded logo, or the name's initial on the theme's mark colours (drawn by CSS, so the name's text stays the name). */
function SiteMark({ siteName, logo, pack }: Pick<SidebarProps, 'siteName' | 'logo' | 'pack'>) {
  if (logo) return <img className="brand-mark brand-logo" data-testid="site-mark" src={logo.src} alt="" />;
  const { mark, onMark } = markColours(schemeColours(pack, 'background'));
  return <span className="brand-mark" data-testid="site-mark" aria-hidden="true" style={{ background: mark, color: onMark, fontFamily: `'${cssFamily(pack.fonts.display)}'` }} data-initial={markInitial(siteName)} />;
}

export function Sidebar(props: SidebarProps) {
  const side = useRef<HTMLElement>(null);
  const listed = listedPages(props);
  const split = usePagesSplit(side, listed.length);
  return (
    <aside className="sidebar" id="sidebar" data-testid="sidebar" ref={side}>
      <div className="site-name" data-testid="site-name"><SiteMark siteName={props.siteName} logo={props.logo} pack={props.pack} /><span className="ellipsis">{props.siteName}</span></div>
      <PageList listed={listed} currentId={props.currentId} title={props.title} onOpen={props.onOpen} onNew={props.onNew} onAllPages={props.onAllPages} style={split.height === undefined ? undefined : { maxHeight: split.height }} />
      <PagesDivider split={split} />
      <OutlineTree {...props.outline} />
      {props.footer}
    </aside>
  );
}
