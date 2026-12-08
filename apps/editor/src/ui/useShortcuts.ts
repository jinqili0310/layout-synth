/** Keys that work anywhere outside a text field: undo and redo, Delete for the selected block, Escape. */
import { useEffect } from 'react';

export interface Shortcuts {
  undo(): void;
  redo(): void;
  deleteSelected(): void;
  escape(): void;
}

function inField(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
}

export function useShortcuts(keys: Shortcuts): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z' && !inField(e.target)) {
        e.preventDefault();
        if (e.shiftKey) keys.redo();
        else keys.undo();
      } else if (mod && e.key.toLowerCase() === 'y' && !inField(e.target)) {
        e.preventDefault();
        keys.redo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !inField(e.target)) {
        e.preventDefault();
        keys.deleteSelected();
      } else if (e.key === 'Escape' && !inField(e.target)) {
        keys.escape();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keys]);
}
