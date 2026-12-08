/** The top bar: the pages sidebar toggle, the page's name, whether it is saved, and the Tools menu. */
import type { ReactNode } from 'react';
import { Icon } from './icons';
import type { SaveState } from './useDocuments';

export interface TopBarProps {
  title: string;
  save: SaveState;
  leftPanel: boolean;
  onLeftPanel(open: boolean): void;
  onRename(title: string): void;
  children: ReactNode;
}

function saveLabel(save: SaveState): string {
  if (save.status === 'failed') return 'Not saved';
  return save.status === 'pending' ? 'Saving…' : 'Saved in this browser';
}

export function TopBar({ title, save, leftPanel, onLeftPanel, onRename, children }: TopBarProps) {
  return (
    <header className="topbar">
      <button type="button" className="tool" aria-label={leftPanel ? 'Hide pages' : 'Show pages'} aria-pressed={leftPanel} data-testid="toggle-left" onClick={() => onLeftPanel(!leftPanel)}>
        <Icon name="panel" />
      </button>
      <input className="title-input" aria-label="Page title" data-testid="page-title" value={title} maxLength={120} placeholder="Untitled" onChange={(e) => onRename(e.target.value)} />
      <span className={save.status === 'failed' ? 'save failed' : 'save'} data-testid="save-state" title={save.status === 'failed' ? save.message : undefined}>{saveLabel(save)}</span>
      <span className="grow" />
      {children}
    </header>
  );
}
