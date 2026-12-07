/** The page as a list of blocks, Notion-style: type, press Enter for a new block, drag a handle to reorder. */
import { useMemo, useRef, useState, type DragEvent } from 'react';
import type { DocBlock, NewBlockKind } from '../model/doc';
import { BlockItem, type BlockActions, type DragHandlers } from './BlockItem';

export interface BlockListProps {
  blocks: readonly DocBlock[];
  problems: ReadonlyMap<string, { empty: boolean; message: string }>;
  focusId: string | undefined;
  selectedId: string | undefined;
  actions: BlockActions;
  moveTo(from: number, to: number): void;
  append(kind: NewBlockKind | 'image'): void;
}

interface DropAt {
  index: number;
  mark: 'before' | 'after';
}

const ADD: readonly { kind: NewBlockKind | 'image'; label: string }[] = [
  { kind: 'text', label: '+ Text' },
  { kind: 'h1', label: '+ Heading 1' },
  { kind: 'h2', label: '+ Heading 2' },
  { kind: 'h3', label: '+ Heading 3' },
  { kind: 'image', label: '+ Image' },
];

function useDrag(moveTo: (from: number, to: number) => void): { drag: DragHandlers; dropAt: DropAt | undefined } {
  const from = useRef<number | undefined>(undefined);
  const target = useRef<DropAt | undefined>(undefined);
  const [dropAt, setDropAt] = useState<DropAt | undefined>();
  const drag = useMemo<DragHandlers>(() => {
    const end = (): void => {
      from.current = undefined;
      target.current = undefined;
      setDropAt(undefined);
    };
    return {
    start(index, event) {
      from.current = index;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', String(index));
      const item = (event.currentTarget as HTMLElement).closest('.block-item');
      if (item) event.dataTransfer.setDragImage(item, 16, 16);
    },
    over(index, event: DragEvent<HTMLDivElement>) {
      if (from.current === undefined) return;
      event.preventDefault();
      const rect = event.currentTarget.getBoundingClientRect();
      const mark = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
      if (target.current?.index !== index || target.current.mark !== mark) {
        target.current = { index, mark };
        setDropAt(target.current);
      }
    },
    drop(event) {
      event.preventDefault();
      const start = from.current;
      const at = target.current;
      if (start !== undefined && at) {
        const slot = at.mark === 'before' ? at.index : at.index + 1;
        moveTo(start, slot > start ? slot - 1 : slot);
      }
      end();
    },
    end,
  };
  }, [moveTo]);
  return { drag, dropAt };
}

export function BlockList({ blocks, problems, focusId, selectedId, actions, moveTo, append }: BlockListProps) {
  const { drag, dropAt } = useDrag(moveTo);
  return (
    <div className="block-list" data-testid="block-list">
      {blocks.length === 0 && <div className="hint">This page is empty. Add a block below.</div>}
      {blocks.map((block, index) => (
        <BlockItem
          key={block.id}
          block={block}
          index={index}
          problem={problems.get(block.id)}
          focus={block.id === focusId}
          selected={block.id === selectedId}
          actions={actions}
          drag={drag}
          dropMark={dropAt?.index === index ? dropAt.mark : undefined}
        />
      ))}
      <div className="add-row">
        {ADD.map((item) => (
          <button key={item.kind} type="button" className="btn" data-testid={`add-${item.kind}`} onClick={() => append(item.kind)}>{item.label}</button>
        ))}
      </div>
    </div>
  );
}
