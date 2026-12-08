/**
 * Typing on the page: a text area over the block being edited, in the block's own font size and line height.
 * Enter adds a text block after it, Backspace in an empty block removes it, "/" in an empty block opens the
 * palette, Alt+Arrow moves the block, Escape stops editing.
 */
import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import type { DocHeading, DocText } from '../model/doc';
import type { PlacedBox } from '../model/geometry';
import { placeholderText } from '../model/page';

export interface InlineEditorProps {
  block: DocText | DocHeading;
  /** Where to draw it, in page pixels; undefined until the solver has placed the block. */
  box: Pick<PlacedBox, 'x' | 'y' | 'width' | 'height' | 'fontSize' | 'lineHeight'>;
  onText(text: string): void;
  onEnter(): void;
  onRemove(): void;
  onSlash(): void;
  onMove(delta: number): void;
  onDone(): void;
}

export function InlineEditor({ block, box, onText, onEnter, onRemove, onSlash, onMove, onDone }: InlineEditorProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const fontSize = box.fontSize ?? 16;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (document.activeElement !== el) {
      el.focus({ preventScroll: true });
      el.setSelectionRange(el.value.length, el.value.length);
    }
    el.style.height = '0px';
    el.style.height = `${Math.max(box.height, el.scrollHeight)}px`;
  }, [block.text, box.height, box.width, fontSize]);

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): void => {
    e.stopPropagation();
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      onMove(e.key === 'ArrowUp' ? -1 : 1);
    } else if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onEnter();
    } else if (e.key === 'Backspace' && block.text === '') {
      e.preventDefault();
      onRemove();
    } else if (e.key === '/' && block.text === '') {
      e.preventDefault();
      onSlash();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onDone();
    }
  };
  return (
    <textarea
      ref={ref}
      className={block.kind === 'heading' ? 'lp-editor lp-heading' : 'lp-editor'}
      data-testid="inline-editor"
      aria-label={block.kind === 'heading' ? `Heading ${block.level} text` : 'Text'}
      placeholder={placeholderText(block)}
      spellCheck={false}
      value={block.text}
      style={{ left: box.x, top: box.y, width: box.width, minHeight: box.height, fontSize: `${fontSize}px`, lineHeight: `${box.lineHeight ?? fontSize}px` }}
      onChange={(e) => onText(e.target.value)}
      onKeyDown={onKeyDown}
      onMouseDown={(e) => e.stopPropagation()}
    />
  );
}
