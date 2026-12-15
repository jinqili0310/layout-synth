/**
 * The left sidebar: the site's name and pages, and "On this page", an outline of the open page's blocks. The site's
 * top and footer are listed with an "every page" tag and are not dragged.
 */
import { memo, useState, type DragEvent, type ReactNode } from 'react';
import type { DocBlock } from '../model/doc';
import { blockName } from '../model/labels';
import { isSiteId } from '../model/site';
import type { PageSummary } from '../model/storage';
import { Icon } from './icons';
import { BLOCK_DRAG_TYPE } from './useCanvasDrop';

export interface SidebarProps {
  siteName: string;
  onAllPages(): void;
  pages: readonly PageSummary[];
  currentId: string;
  title: string;
  blocks: readonly DocBlock[];
  problems: ReadonlyMap<string, { empty: boolean; message: string }>;
  selectedId: string | undefined;
  onOpen(id: string): void;
  onNew(): void;
  onSelect(id: string): void;
  /** Moves a block to just before the block now at `slot` (or last). */
  onMove(id: string, slot: number): void;
  /** Shown under the outline ("First steps"). */
  footer?: ReactNode;
}

const OUTLINE_MAX = 400;
const DRAG_TYPE = BLOCK_DRAG_TYPE;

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

function slotOf(index: number, e: DragEvent<HTMLElement>): number {
  const rect = e.currentTarget.getBoundingClientRect();
  return e.clientY > rect.top + rect.height / 2 ? index + 1 : index;
}

const Outline = memo(function Outline({ blocks, problems, selectedId, onSelect, onMove }: Pick<SidebarProps, 'blocks' | 'problems' | 'selectedId' | 'onSelect' | 'onMove'>) {
  const [drop, setDrop] = useState<number | undefined>();
  const shown = blocks.slice(0, OUTLINE_MAX);
  const onDrop = (e: DragEvent<HTMLElement>, index: number): void => {
    const id = e.dataTransfer.getData(DRAG_TYPE);
    setDrop(undefined);
    if (id) {
      e.preventDefault();
      onMove(id, slotOf(index, e));
    }
  };
  return (
    <section className="side-section outline">
      <div className="side-head"><span>On this page</span></div>
      {blocks.length === 0 && <p className="side-empty">No blocks yet. Add one from the panel on the right.</p>}
      <ul className="outline-list" data-testid="outline">
        {shown.map((block, i) => {
          const problem = problems.get(block.id);
          const shared = isSiteId(block.id);
          const classes = ['outline-item', block.id === selectedId ? 'on' : '', drop === i ? 'drop-before' : '', drop === i + 1 && i === shown.length - 1 ? 'drop-after' : ''].filter(Boolean).join(' ');
          return (
            <li
              key={block.id}
              className={classes}
              data-testid="outline-item"
              data-block-id={block.id}
              data-shared={shared || undefined}
              draggable={!shared}
              onDragStart={(e) => { e.dataTransfer.setData(DRAG_TYPE, block.id); e.dataTransfer.effectAllowed = 'move'; }}
              onDragOver={(e) => { e.preventDefault(); setDrop(slotOf(i, e)); }}
              onDragLeave={() => setDrop(undefined)}
              onDrop={(e) => onDrop(e, i)}
              onClick={() => onSelect(block.id)}
            >
              <span className="ellipsis">{blockName(block)}</span>
              {shared && <span className="outline-tag">every page</span>}
              {problem && !problem.empty && <span className="outline-warn" title={problem.message}><Icon name="warning" size={13} /></span>}
            </li>
          );
        })}
      </ul>
      {blocks.length > OUTLINE_MAX && <p className="side-empty">{`and ${blocks.length - OUTLINE_MAX} more`}</p>}
    </section>
  );
});

export function Sidebar(props: SidebarProps) {
  return (
    <aside className="sidebar" data-testid="sidebar">
      <div className="site-name" data-testid="site-name"><span className="brand-mark" aria-hidden="true" /><span className="ellipsis">{props.siteName}</span></div>
      <PageList pages={props.pages} currentId={props.currentId} title={props.title} onOpen={props.onOpen} onNew={props.onNew} onAllPages={props.onAllPages} />
      <Outline blocks={props.blocks} problems={props.problems} selectedId={props.selectedId} onSelect={props.onSelect} onMove={props.onMove} />
      {props.footer}
    </aside>
  );
}
