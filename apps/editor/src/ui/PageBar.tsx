/** Which page is open: switch, create, rename, delete, or open a sample or random page. */
import { useState } from 'react';
import type { PageSummary } from '../model/storage';
import type { SaveState } from './useDocuments';

export interface PageBarProps {
  pages: readonly PageSummary[];
  currentId: string;
  title: string;
  save: SaveState;
  onOpen(id: string): void;
  onNew(): void;
  onRename(title: string): void;
  onDelete(): void;
  onSample(): void;
  onRandom(blocks: number, seed: number): void;
}

const RANDOM_SIZES = [30, 200, 1000] as const;

function saveLabel(save: SaveState): string {
  if (save.status === 'failed') return 'Not saved';
  return save.status === 'pending' ? 'Saving…' : 'Saved';
}

export function PageBar({ pages, currentId, title, save, onOpen, onNew, onRename, onDelete, onSample, onRandom }: PageBarProps) {
  const [size, setSize] = useState<number>(RANDOM_SIZES[1]);
  const [seed, setSeed] = useState(1);
  const listed = pages.some((p) => p.id === currentId) ? pages : [...pages, { id: currentId, title, blocks: 0 }];
  return (
    <div className="bar">
      <select className="input" aria-label="Page" data-testid="page-select" value={currentId} onChange={(e) => onOpen(e.target.value)}>
        {listed.map((p) => <option key={p.id} value={p.id}>{p.title || 'Untitled'}</option>)}
      </select>
      <input className="input title" aria-label="Page title" data-testid="page-title" value={title} maxLength={120} onChange={(e) => onRename(e.target.value)} />
      <button type="button" className="btn" onClick={onNew}>New page</button>
      <button type="button" className="btn" onClick={() => window.confirm(`Delete "${title}"?`) && onDelete()}>Delete page</button>
      <span className="sep" />
      <button type="button" className="btn" data-testid="sample-page" onClick={onSample}>Sample page</button>
      <select className="input" aria-label="Random page size" value={size} onChange={(e) => setSize(Number(e.target.value))}>
        {RANDOM_SIZES.map((n) => <option key={n} value={n}>{`${n} blocks`}</option>)}
      </select>
      <button
        type="button"
        className="btn"
        data-testid="random-page"
        onClick={() => {
          onRandom(size, seed);
          setSeed(seed + 1);
        }}
      >
        Random page
      </button>
      <span className="grow" />
      <span className={save.status === 'failed' ? 'save failed' : 'save'} data-testid="save-state" title={save.status === 'failed' ? save.message : undefined}>{saveLabel(save)}</span>
    </div>
  );
}
