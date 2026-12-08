/** "See it as a visitor": the downloaded page, full window, with no editor around it. */
import { useEffect } from 'react';
import { Icon } from './icons';

export function Preview({ html, onExit }: { html: string; onExit(): void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onExit]);
  return (
    <div className="preview" role="dialog" aria-label="Preview" data-testid="preview-overlay">
      <iframe className="preview-frame" title="Page preview" data-testid="preview-frame" srcDoc={html} />
      <button type="button" className="btn primary preview-exit" data-testid="exit-preview" onClick={onExit}><Icon name="close" size={14} />Exit preview</button>
    </div>
  );
}
