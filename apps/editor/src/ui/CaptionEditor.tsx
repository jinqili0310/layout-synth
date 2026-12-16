/**
 * Typing an image's caption on the page: a text area over the caption, in its own font size and line height.
 * Enter or Escape stops editing; a caption left with no words is removed when editing stops (useEditing.ts).
 */
import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import type { DocImage } from '../model/doc';
import { pictureHeight, type PlacedBox } from '../model/geometry';

export interface CaptionEditorProps {
  block: DocImage;
  box: PlacedBox;
  onText(text: string): void;
  onDone(): void;
}

export function CaptionEditor({ block, box, onText, onDone }: CaptionEditorProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const fontSize = box.caption?.fontSize ?? 16;
  const lineHeight = box.caption?.lineHeight ?? fontSize;
  const height = box.caption?.height ?? lineHeight;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (document.activeElement !== el) {
      el.focus({ preventScroll: true });
      el.setSelectionRange(el.value.length, el.value.length);
    }
    el.style.height = '0px';
    el.style.height = `${Math.max(height, el.scrollHeight)}px`;
  }, [block.caption, height, box.width, fontSize]);

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): void => {
    e.stopPropagation();
    if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
      e.preventDefault();
      onDone();
    }
  };
  return (
    <textarea
      ref={ref}
      className="lp-editor lp-caption-editor"
      data-testid="caption-editor"
      aria-label="Caption"
      placeholder="Write a caption"
      spellCheck={false}
      value={block.caption ?? ''}
      style={{ left: box.x, top: box.y + pictureHeight(box), width: box.width, minHeight: height, fontSize: `${fontSize}px`, lineHeight: `${lineHeight}px` }}
      onChange={(e) => onText(e.target.value)}
      onKeyDown={onKeyDown}
      onMouseDown={(e) => e.stopPropagation()}
    />
  );
}
