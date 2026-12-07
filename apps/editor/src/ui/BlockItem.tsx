/** One block in the list: its kind, its text or picture, width limits, and why it is not laid out (if so). */
import { memo, useEffect, useRef, type DragEvent, type KeyboardEvent } from 'react';
import type { DocBlock, DocHeading, DocText, NewBlockKind } from '../model/doc';
import { withoutUndefined } from '../model/edits';
import { ImageFields } from './ImageFields';

export interface BlockActions {
  change(block: DocBlock): void;
  remove(id: string, focusPrevious: boolean): void;
  move(id: string, delta: number): void;
  insertAfter(id: string, kind: NewBlockKind): void;
  select(id: string): void;
}

export interface DragHandlers {
  start(index: number, event: DragEvent): void;
  over(index: number, event: DragEvent<HTMLDivElement>): void;
  drop(event: DragEvent): void;
  end(): void;
}

export interface BlockItemProps {
  block: DocBlock;
  index: number;
  problem: { empty: boolean; message: string } | undefined;
  focus: boolean;
  selected: boolean;
  actions: BlockActions;
  drag: DragHandlers;
  /** Where a dragged block would land: above or below this one. */
  dropMark: 'before' | 'after' | undefined;
}

const KIND_LABEL: Readonly<Record<string, string>> = { text: 'Text', h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3', image: 'Image' };

function kindOf(block: DocBlock): string {
  return block.kind === 'heading' ? `h${block.level}` : block.kind;
}

function convert(block: DocBlock, kind: string): DocBlock {
  if (block.kind === 'image') return block;
  const { id, text } = block;
  if (kind === 'text') return withoutUndefined({ id, kind: 'text', text, minWidth: block.kind === 'text' ? block.minWidth : undefined, maxWidth: block.kind === 'text' ? block.maxWidth : undefined });
  return { id, kind: 'heading', level: kind === 'h1' ? 1 : kind === 'h2' ? 2 : 3, text };
}

function widthValue(raw: string): number | undefined {
  return raw.trim() === '' ? undefined : Number(raw);
}

function WidthLimits({ block, onChange }: { block: DocBlock; onChange(block: DocBlock): void }) {
  if (block.kind === 'heading') return null;
  const set = (key: 'minWidth' | 'maxWidth', raw: string): void => onChange(withoutUndefined({ ...block, [key]: widthValue(raw) }));
  return (
    <details className="limits">
      <summary>Width limits</summary>
      <div className="field-row small">
        <label>Min <input className="input num" type="number" aria-label="Minimum width" placeholder="0–224" value={block.minWidth ?? ''} onChange={(e) => set('minWidth', e.target.value)} /> px</label>
        <label>Max <input className="input num" type="number" aria-label="Maximum width" placeholder="≥ 720" value={block.maxWidth ?? ''} onChange={(e) => set('maxWidth', e.target.value)} /> px</label>
      </div>
    </details>
  );
}

function TextField({ block, focus, actions }: { block: DocText | DocHeading; focus: boolean; actions: BlockActions }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus]);
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      actions.move(block.id, e.key === 'ArrowUp' ? -1 : 1);
    } else if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      actions.insertAfter(block.id, 'text');
    } else if (e.key === 'Backspace' && block.text === '') {
      e.preventDefault();
      actions.remove(block.id, true);
    }
  };
  return (
    <textarea
      ref={ref}
      className={block.kind === 'heading' ? `text-input heading-input h${block.level}` : 'text-input'}
      rows={1}
      aria-label={block.kind === 'heading' ? `Heading ${block.level} text` : 'Text'}
      placeholder={block.kind === 'heading' ? 'Heading' : 'Type something…'}
      value={block.text}
      onChange={(e) => actions.change({ ...block, text: e.target.value })}
      onKeyDown={onKeyDown}
      onFocus={() => actions.select(block.id)}
    />
  );
}

export const BlockItem = memo(function BlockItem({ block, index, problem, focus, selected, actions, drag, dropMark }: BlockItemProps) {
  const kind = kindOf(block);
  const classes = ['block-item', selected ? 'selected' : '', dropMark ? `drop-${dropMark}` : ''].filter(Boolean).join(' ');
  return (
    <div
      className={classes}
      data-testid="block-item"
      data-block-id={block.id}
      data-index={index}
      onDragOver={(e) => drag.over(index, e)}
      onDrop={drag.drop}
    >
      <div className="block-tools">
        <span className="handle" title="Drag to move (or Alt+Arrow keys)" data-testid="drag-handle" draggable onDragStart={(e) => drag.start(index, e)} onDragEnd={drag.end}>⋮⋮</span>
        <select className="kind" aria-label="Block kind" value={kind} disabled={block.kind === 'image'} onChange={(e) => actions.change(convert(block, e.target.value))}>
          {(block.kind === 'image' ? ['image'] : ['text', 'h1', 'h2', 'h3']).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </select>
        <span className="grow" />
        <button type="button" className="icon" aria-label="Move up" onClick={() => actions.move(block.id, -1)}>↑</button>
        <button type="button" className="icon" aria-label="Move down" onClick={() => actions.move(block.id, 1)}>↓</button>
        <button type="button" className="icon" aria-label="Delete block" onClick={() => actions.remove(block.id, false)}>✕</button>
      </div>
      {block.kind === 'image'
        ? <ImageFields block={block} onChange={actions.change} />
        : <TextField block={block} focus={focus} actions={actions} />}
      <WidthLimits block={block} onChange={actions.change} />
      {problem && !problem.empty && <div className="problem" role="alert">{problem.message}</div>}
      {problem?.empty && block.kind === 'image' && <div className="hint">{problem.message}</div>}
    </div>
  );
});
