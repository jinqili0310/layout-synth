/**
 * "On this page": the open page's blocks grouped by section (model/sections.ts). A section row selects the section
 * (its colour then applies to it); its blocks are nested under it and drag to reorder, the page drawn live as the
 * drop would give it (outlineDrag.ts), as a drag on the canvas is; "Add block" at the end of a
 * section opens the palette with the insertion point after the section's last block. The site's top and footer are
 * sections of their own, tagged "every page", and are not dragged.
 */
import { memo, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import type { DocBlock, SectionTone } from '../model/doc';
import { blockName } from '../model/labels';
import { sectionGroups, sectionName, type SectionGroup } from '../model/sections';
import { isSiteId } from '../model/site';
import { schemeColours, type Pack } from '../theme/packs';
import { Icon } from './icons';
import { revealInScroller } from './reveal';
import type { OutlinePreview } from './outlineDrag';
import { BLOCK_DRAG_TYPE } from './useCanvasDrop';

export interface OutlineTreeProps {
  blocks: readonly DocBlock[];
  tones: Readonly<Record<string, SectionTone>> | undefined;
  pack: Pack;
  problems: ReadonlyMap<string, { empty: boolean; message: string }>;
  selectedId: string | undefined;
  selectedSection: string | undefined;
  /**
   * The section the editor is on (useSections `key`, the one source the section bar also names): marked
   * "you are here", apart from the selection.
   */
  currentSection: string | undefined;
  onSelect(id: string): void;
  onSelectSection(key: string): void;
  onAddToSection(group: SectionGroup): void;
  /** Moves a block to just before the block now at `slot` (or last). */
  onMove(id: string, slot: number): void;
  /** The live preview of a block dragged from here (outlineDrag.ts): the page drawn as the drop would give it. */
  live?: OutlinePreview;
}

const OUTLINE_MAX = 400;

function slotOf(index: number, e: DragEvent<HTMLElement>): number {
  const rect = e.currentTarget.getBoundingClientRect();
  return e.clientY > rect.top + rect.height / 2 ? index + 1 : index;
}

interface ItemProps {
  block: DocBlock;
  index: number;
  last: boolean;
  drop: number | undefined;
  props: OutlineTreeProps;
  setDrop(slot: number | undefined): void;
}

function Item({ block, index, last, drop, props, setDrop }: ItemProps) {
  const problem = props.problems.get(block.id);
  const shared = isSiteId(block.id);
  const classes = ['outline-item', block.id === props.selectedId ? 'on' : '', drop === index ? 'drop-before' : '', last && drop === index + 1 ? 'drop-after' : ''].filter(Boolean).join(' ');
  const onDrop = (e: DragEvent<HTMLElement>): void => {
    const id = e.dataTransfer.getData(BLOCK_DRAG_TYPE);
    setDrop(undefined);
    if (id) {
      e.preventDefault();
      const shown = props.live?.drop();
      props.onMove(id, shown ?? slotOf(index, e));
    }
  };
  const onDragOver = (e: DragEvent<HTMLElement>): void => {
    e.preventDefault();
    const slot = slotOf(index, e);
    setDrop(slot);
    props.live?.hover(slot);
  };
  return (
    <li
      className={classes} data-testid="outline-item" data-block-id={block.id} data-shared={shared || undefined} draggable={!shared}
      onDragStart={(e) => { e.dataTransfer.setData(BLOCK_DRAG_TYPE, block.id); e.dataTransfer.effectAllowed = 'move'; props.live?.begin(block.id); }}
      onDragEnd={() => props.live?.end()}
      onDragOver={onDragOver}
      onDragLeave={() => setDrop(undefined)}
      onDrop={onDrop}
      onClick={() => props.onSelect(block.id)}
    >
      <span className="ellipsis">{blockName(block)}</span>
      {problem && !problem.empty && <span className="outline-warn" title={problem.message}><Icon name="warning" size={13} /></span>}
    </li>
  );
}

function SectionRow({ group, props, count }: { group: SectionGroup; props: OutlineTreeProps; count: number }) {
  const tone = props.tones?.[group.key] ?? 'background';
  const name = sectionName(group.key, props.blocks);
  const on = props.selectedSection === group.key;
  const current = props.currentSection === group.key;
  const classes = ['outline-section', on ? 'on' : '', current ? 'current' : ''].filter(Boolean).join(' ');
  return (
    <button
      type="button" className={classes} data-testid="outline-section-row" aria-pressed={on} aria-current={current ? 'location' : undefined}
      data-current={current || undefined} title={`Select the section "${name}"`} onClick={() => props.onSelectSection(group.key)}
    >
      <span className="tone-dot" data-tone={tone} style={{ background: schemeColours(props.pack, tone).bg }} />
      <span className="ellipsis">{name}</span>
      {group.shared ? <span className="outline-tag">every page</span> : <span className="outline-count">{count}</span>}
    </button>
  );
}

export const OutlineTree = memo(function OutlineTree(props: OutlineTreeProps) {
  const [drop, setDrop] = useState<number | undefined>();
  const groups = useMemo(() => sectionGroups(props.blocks), [props.blocks]);
  const byId = useMemo(() => new Map(props.blocks.map((b, i) => [b.id, { block: b, index: i }])), [props.blocks]);
  const lastIndex = Math.min(props.blocks.length, OUTLINE_MAX) - 1;
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    revealInScroller(list.current?.querySelector('.outline-section.current'));
  }, [props.currentSection]);
  useEffect(() => {
    // A shorter list (window resize, sidebar divider) can hide the current row without the section changing.
    const box = list.current?.closest('.side-scroll');
    if (!box || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(() => revealInScroller(list.current?.querySelector('.outline-section.current')));
    watch.observe(box);
    return () => watch.disconnect();
  }, []);
  return (
    <section className="side-section outline">
      <div className="side-head"><span>On this page</span></div>
      <div className="side-scroll">
        {props.blocks.length === 0 && <p className="side-empty">No blocks yet. Add one from the panel on the right.</p>}
        <ul className="outline-list" data-testid="outline" ref={list} onDragLeave={(e) => { if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) props.live?.hover(undefined); }}>
          {groups.map((group) => {
            const items = group.ids.flatMap((id) => {
              const at = byId.get(id);
              return at && at.index <= lastIndex ? [at] : [];
            });
            if (items.length === 0) return null;
            return (
              <li key={group.key} className="outline-group" data-testid="outline-section" data-section={group.key} data-shared={group.shared || undefined}>
                <SectionRow group={group} props={props} count={group.ids.length} />
                <ul className="outline-blocks">
                  {items.map(({ block, index }) => <Item key={block.id} block={block} index={index} last={index === lastIndex} drop={drop} props={props} setDrop={setDrop} />)}
                </ul>
                {!group.shared && (
                  <button type="button" className="outline-add" data-testid="section-add" data-section={group.key} onClick={() => props.onAddToSection(group)}>
                    <Icon name="plus" size={12} />Add block
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {props.blocks.length > OUTLINE_MAX && <p className="side-empty">{`and ${props.blocks.length - OUTLINE_MAX} more`}</p>}
      </div>
    </section>
  );
});
