/**
 * The selected block's chrome, drawn over the scaled page at screen size: an outline, the blue tab (drag its grip
 * to move the block, as the block itself can be; settings, move up and down, duplicate, delete), "+" handles on its
 * edges, and the blue line where the next block goes. The canvas starts the move (Canvas.tsx, useBlockMove.ts).
 */
import type { PlacedBox } from '../model/geometry';
import type { Insertion } from '../model/insertion';
import { Icon } from './icons';
import { ResizeHandles, type ResizeSpec } from './ResizeHandles';

export interface ScreenRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** A box's rectangle on screen, relative to the canvas stage. */
export function screenRect(box: Pick<PlacedBox, 'x' | 'y' | 'width' | 'height'>, scale: number, padding: number): ScreenRect {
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
  onPlus(where: Insertion['where'], beside: boolean): void;
  /** Present when the block can be resized (headings always take the full width). */
  resize?: ResizeSpec;
  /**
   * The site's top or footer (site.ts), shown on every page: it can't be moved, copied or deleted here, and
   * blocks are added only below the top or above the footer.
   */
  shared?: 'top' | 'footer';
  /** A selected image without a caption: "Add caption" under its picture. */
  onAddCaption?: () => void;
}

type PlusSide = 'left' | 'right' | 'bottom';

const PLUS_LABEL: Readonly<Record<PlusSide, string>> = { left: 'Add a block above', right: 'Add a block beside', bottom: 'Add a block below' };

function Plus({ side, onPlus }: { side: PlusSide; onPlus: SelectionChromeProps['onPlus'] }) {
  const label = PLUS_LABEL[side];
  return (
    <button type="button" className={`plus plus-${side}`} aria-label={label} title={label} data-testid={`plus-${side}`} onMouseDown={(e) => e.stopPropagation()} onClick={() => onPlus(side === 'left' ? 'before' : 'after', side === 'right')}>
      <Icon name="plus" size={12} />
    </button>
  );
}

function SharedTab({ id, label, onSettings }: Pick<SelectionChromeProps, 'id' | 'label' | 'onSettings'>) {
  return (
    <div className="chrome-tab shared" data-testid="block-tab-handle" data-shared={id} onMouseDown={(e) => e.stopPropagation()} title="Shown on every page; edit it once here or in Settings">
      <Icon name="page" size={12} />
      <span className="chrome-label">{`${label} · every page`}</span>
      <button type="button" aria-label="Block settings" title="Settings" onClick={onSettings}><Icon name="settings" size={12} /></button>
    </div>
  );
}

export function SelectionChrome({ rect, id, label, onSettings, onDuplicate, onDelete, onMove, onPlus, resize, shared, onAddCaption }: SelectionChromeProps) {
  return (
    <div className="chrome" style={rect} data-testid="selection" data-block-id={id}>
      <div className="chrome-outline" />
      {shared ? <SharedTab id={id} label={label} onSettings={onSettings} /> : (
        <div className="chrome-tab" data-testid="block-tab-handle" data-grip={id} onMouseDown={(e) => e.stopPropagation()} title="Drag to move (or drag the block itself); Alt+↑ / Alt+↓ moves it up or down">
          <Icon name="grip" size={12} />
          <span className="chrome-label">{label}</span>
          <button type="button" aria-label="Block settings" title="Settings" onClick={onSettings}><Icon name="settings" size={12} /></button>
          <button type="button" aria-label="Move block up" title="Move up (Alt+↑)" onClick={() => onMove(-1)}><Icon name="up" size={12} /></button>
          <button type="button" aria-label="Move block down" title="Move down (Alt+↓)" onClick={() => onMove(1)}><Icon name="down" size={12} /></button>
          <button type="button" aria-label="Duplicate block" title="Duplicate" onClick={onDuplicate}><Icon name="copy" size={12} /></button>
          <button type="button" aria-label="Delete" title="Delete" onClick={onDelete}><Icon name="trash" size={12} /></button>
        </div>
      )}
      {resize && <ResizeHandles spec={resize} />}
      {onAddCaption && (
        <button type="button" className="chrome-caption" data-testid="add-caption" title="Add words under the picture" onMouseDown={(e) => e.stopPropagation()} onClick={onAddCaption}>
          <Icon name="plus" size={12} />
          <span>Add caption</span>
        </button>
      )}
      {shared !== 'top' && <Plus side="left" onPlus={onPlus} />}
      {!shared && <Plus side="right" onPlus={onPlus} />}
      {shared !== 'footer' && <Plus side="bottom" onPlus={onPlus} />}
    </div>
  );
}

/**
 * The blue line where the next block (or a dragged one) goes: above or below a box, as wide as it; or, for a
 * block to go beside it, down its right edge.
 */
export function InsertLine({ rect, where, testId, beside = false }: { rect: ScreenRect; where: Insertion['where']; testId: string; beside?: boolean }) {
  if (beside) return <div className="insert-line insert-line-beside" data-testid={testId} data-where="beside" style={{ left: rect.left + rect.width + 4, top: rect.top, height: rect.height }} />;
  const top = where === 'before' ? rect.top - 6 : rect.top + rect.height + 4;
  return <div className="insert-line" data-testid={testId} data-where={where} style={{ left: rect.left, width: rect.width, top }} />;
}
