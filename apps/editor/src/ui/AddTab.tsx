/** The Add tab: where the next block goes, a search box, and the block palette (click to add, or drag). */
import { useEffect, useRef, useState } from 'react';
import { matchesSearch, PALETTE, type AddKind, type PaletteItem } from '../model/labels';

export const ADD_DRAG_TYPE = 'application/x-layout-add';

export interface AddTabProps {
  /** "under Heading "Prices"": where a clicked block goes. */
  hint: string;
  /** Changes whenever the search box should take the focus ("/" in an empty block). */
  focusSearch: number;
  onAdd(kind: AddKind): void;
}

export function AddTab({ hint, focusSearch, onAdd }: AddTabProps) {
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
          <button
            key={item.kind}
            type="button"
            className="palette-item"
            data-testid={`add-${item.kind}`}
            draggable
            onDragStart={(e) => { e.dataTransfer.setData(ADD_DRAG_TYPE, item.kind); e.dataTransfer.effectAllowed = 'copy'; }}
            onClick={() => onAdd(item.kind)}
          >
            <span className="palette-glyph" aria-hidden="true">{item.glyph}</span>
            {item.label}
          </button>
        ))}
      </div>
    </section>
  );
}
