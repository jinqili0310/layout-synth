/**
 * The selected block's chrome, drawn over the scaled page at screen size: an outline, the blue tab (drag it to
 * move the block; settings, duplicate, delete), "+" handles on its edges, and the blue line where the next block
 * goes.
 */
import type { DragEvent } from 'react';
import type { PlacedBox } from '../model/geometry';
import type { Insertion } from '../model/insertion';
import { Icon } from './icons';

export const BLOCK_DRAG_TYPE = 'application/x-layout-block';

export interface ScreenRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** A box's rectangle on screen, relative to the canvas stage. */
export function screenRect(box: PlacedBox, scale: number, padding: number): ScreenRect {
  return { left: box.x * scale, top: (box.y + padding) * scale, width: box.width * scale, height: box.height * scale };
}

export interface SelectionChromeProps {
  rect: ScreenRect;
  id: string;
  label: string;
  onSettings(): void;
  onDuplicate(): void;
  onDelete(): void;
  onMove(delta: number): void;
  onPlus(where: Insertion['where']): void;
}

function Plus({ where, side, onPlus }: { where: Insertion['where']; side: 'left' | 'right' | 'bottom'; onPlus(where: Insertion['where']): void }) {
  const label = side === 'left' ? 'Add a block before' : side === 'right' ? 'Add a block after' : 'Add a block below';
  return (
    <button type="button" className={`plus plus-${side}`} aria-label={label} title={label} data-testid={`plus-${side}`} onMouseDown={(e) => e.stopPropagation()} onClick={() => onPlus(where)}>
      <Icon name="plus" size={12} />
    </button>
  );
}

export function SelectionChrome({ rect, id, label, onSettings, onDuplicate, onDelete, onMove, onPlus }: SelectionChromeProps) {
  const onDragStart = (e: DragEvent): void => {
    e.dataTransfer.setData(BLOCK_DRAG_TYPE, id);
    e.dataTransfer.effectAllowed = 'move';
  };
  return (
    <div className="chrome" style={rect} data-testid="selection">
      <div className="chrome-outline" />
      <div className="chrome-tab" data-testid="block-tab-handle" draggable onDragStart={onDragStart} onMouseDown={(e) => e.stopPropagation()} title="Drag to move">
        <Icon name="grip" size={12} />
        <span className="chrome-label">{label}</span>
        <button type="button" aria-label="Block settings" title="Settings" onClick={onSettings}><Icon name="settings" size={12} /></button>
        <button type="button" aria-label="Move block up" title="Move up" onClick={() => onMove(-1)}><Icon name="up" size={12} /></button>
        <button type="button" aria-label="Move block down" title="Move down" onClick={() => onMove(1)}><Icon name="down" size={12} /></button>
        <button type="button" aria-label="Duplicate block" title="Duplicate" onClick={onDuplicate}><Icon name="copy" size={12} /></button>
        <button type="button" aria-label="Delete" title="Delete" onClick={onDelete}><Icon name="trash" size={12} /></button>
      </div>
      <Plus where="before" side="left" onPlus={onPlus} />
      <Plus where="after" side="right" onPlus={onPlus} />
      <Plus where="after" side="bottom" onPlus={onPlus} />
    </div>
  );
}

/** The blue line where the next block (or a dragged one) goes: above or below a box, as wide as it. */
export function InsertLine({ rect, where, testId }: { rect: ScreenRect; where: Insertion['where']; testId: string }) {
  const top = where === 'before' ? rect.top - 6 : rect.top + rect.height + 4;
  return <div className="insert-line" data-testid={testId} data-where={where} style={{ left: rect.left, width: rect.width, top }} />;
}
