/** The Add tab: where the next block goes, a search box, and the block palette (click to add, or drag). */
import { useEffect, useRef, useState } from 'react';
import { matchesSearch, PALETTE, type AddKind, type PaletteItem } from '../model/labels';
import type { Pack } from '../theme/packs';
import { PaletteTile } from './PaletteTile';
import { PictureCard } from './PictureCard';

export const ADD_DRAG_TYPE = 'application/x-layout-add';
/** Also set when the dragged palette item is a heading, so a drag can be judged before it is dropped. */
const HEADING_KINDS: ReadonlySet<AddKind> = new Set<AddKind>(['h1', 'h2', 'h3', 'menu', 'footer']);
export const ADD_HEADING_TYPE = 'application/x-layout-add-heading';

/** The palette item being dragged: a drag's data can only be read at the drop, the live preview needs it before. */
let dragged: AddKind | undefined;
export function draggedAddKind(): AddKind | undefined {
  return dragged;
}

export interface AddTabProps {
  /** "under Heading "Prices"": where a clicked block goes. */
  hint: string;
  /** Changes whenever the search box should take the focus ("/" in an empty block). */
  focusSearch: number;
  /** The theme pack, for the placeholder picture's colours. */
  pack: Pack;
  onAdd(kind: AddKind): void;
  onAddPicture(src: string): void;
}

export function AddTab({ hint, focusSearch, pack, onAdd, onAddPicture }: AddTabProps) {
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focusSearch > 0) search.current?.focus();
  }, [focusSearch]);
  const groups = PALETTE.map((g) => ({ ...g, items: g.items.filter((item) => matchesSearch(item, query)) })).filter((g) => g.items.length > 0);
  const first = groups[0]?.items[0];
  return (
    <div className="tab-body" data-testid="add-tab">
      <div className="next-hint" data-testid="next-hint">
        <div><strong>Next block:</strong> <span className="accent-text">{hint}</span></div>
        <div className="muted">Click a name to add it at the blue line, or drag it anywhere on the page.</div>
      </div>
      <input
        ref={search}
        className="input search"
        type="search"
        placeholder="Search blocks"
        aria-label="Search blocks"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && first) {
            e.preventDefault();
            onAdd(first.kind);
            setQuery('');
          }
        }}
      />
      {query === '' && <PictureCard pack={pack} onAdd={onAddPicture} />}
      {groups.map((group) => <PaletteGroup key={group.name} name={group.name} items={group.items} onAdd={onAdd} />)}
      {groups.length === 0 && <p className="muted">No block matches.</p>}
    </div>
  );
}

function PaletteGroup({ name, items, onAdd }: { name: string; items: readonly PaletteItem[]; onAdd(kind: AddKind): void }) {
  return (
    <section className="palette-group">
      <h3 className="palette-title">{name}</h3>
      <div className="palette-grid">
        {items.map((item) => (
          <PaletteTile
            key={item.kind}
            item={item}
            data-testid={`add-${item.kind}`}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData(ADD_DRAG_TYPE, item.kind);
              if (HEADING_KINDS.has(item.kind)) e.dataTransfer.setData(ADD_HEADING_TYPE, '1');
              e.dataTransfer.effectAllowed = 'copy';
              dragged = item.kind;
            }}
            onDragEnd={() => {
              dragged = undefined;
            }}
            onClick={() => onAdd(item.kind)}
          />
        ))}
      </div>
    </section>
  );
}
