/** The row above the canvas: device widths, the width ruler, zoom and fit, then undo, Preview and Download. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Breakpoints } from '../model/breakpoints';
import { MAX_WIDTH, MIN_WIDTH } from '../model/limits';
import { Icon, type IconName } from './icons';
import { Ruler } from './Ruler';

const DEVICE_BUTTONS: readonly { icon: IconName; label: string; width: number; from: number; to: number }[] = [
  { icon: 'phone', label: 'Phone width', width: 390, from: MIN_WIDTH, to: 559 },
  { icon: 'tablet', label: 'Tablet width', width: 820, from: 560, to: 1023 },
  { icon: 'desktop', label: 'Desktop width', width: 1440, from: 1024, to: MAX_WIDTH },
];

const ZOOM_STEP = 1.25;

export interface ToolbarProps {
  width: number;
  fit: boolean;
  /** The page's scale on screen (fit scale times zoom). */
  scale: number;
  zoom: number;
  points: Breakpoints | undefined;
  canUndo: boolean;
  canRedo: boolean;
  rightPanel: boolean;
  grid: boolean;
  onGrid(on: boolean): void;
  onWidth(width: number): void;
  onFit(fit: boolean): void;
  onZoom(zoom: number): void;
  onUndo(): void;
  onRedo(): void;
  onRightPanel(open: boolean): void;
  onPreview(): void;
  onDownload(): void;
}

function clampWidth(value: number): number {
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(value)));
}

function IconButton({ icon, label, onClick, pressed, disabled, testId, children }: {
  icon: IconName; label: string; onClick(): void; pressed?: boolean; disabled?: boolean; testId?: string; children?: ReactNode;
}) {
  return (
    <button type="button" className={pressed ? 'tool on' : 'tool'} aria-label={label} title={label} aria-pressed={pressed} disabled={disabled} data-testid={testId} onClick={onClick}>
      <Icon name={icon} />
      {children}
    </button>
  );
}

/**
 * The typed width: what is typed stays in the field (a half-typed "12" is not a width) until Enter or leaving
 * the field sets the width, clamped to the limits; Escape gives the field the current width back. A step with
 * the arrow keys or the spinner (the input's native change event, which typing does not fire) sets it at once.
 */
function WidthField({ width, onWidth }: { width: number; onWidth(width: number): void }) {
  const [typed, setTyped] = useState<string | undefined>(undefined);
  const input = useRef<HTMLInputElement>(null);
  const commit = (text: string | undefined): void => {
    if (text === undefined) return;
    setTyped(undefined);
    const value = Number(text);
    if (text.trim() !== '' && Number.isFinite(value)) onWidth(value);
  };
  const commitRef = useRef(commit);
  commitRef.current = commit;
  useEffect(() => {
    const el = input.current;
    const onStep = (): void => commitRef.current(el?.value);
    el?.addEventListener('change', onStep);
    return () => el?.removeEventListener('change', onStep);
  }, []);
  return (
    <label className="width-field">
      <input
        ref={input} className="width-input" type="number" aria-label="Width" data-testid="width-input" min={MIN_WIDTH} max={MAX_WIDTH}
        value={typed ?? width} onChange={(e) => setTyped(e.target.value)} onBlur={() => commit(typed)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit(typed);
          else if (e.key === 'Escape') setTyped(undefined);
        }}
      />
      px
    </label>
  );
}

export function Toolbar(props: ToolbarProps) {
  const { width, fit, scale, zoom } = props;
  const setWidth = (w: number): void => {
    props.onFit(false);
    props.onWidth(clampWidth(w));
  };
  return (
    <div className="toolbar" role="toolbar" aria-label="View">
      <div className="tool-group">
        {DEVICE_BUTTONS.map((d) => (
          <IconButton key={d.icon} icon={d.icon} label={d.label} testId={`device-${d.icon}`} pressed={width >= d.from && width <= d.to} onClick={() => setWidth(d.width)} />
        ))}
      </div>
      <Ruler width={width} points={props.points} disabled={false} onWidth={setWidth} />
      <WidthField width={width} onWidth={setWidth} />
      <div className="tool-group">
        <IconButton icon="zoomOut" label="Zoom out" testId="zoom-out" onClick={() => props.onZoom(zoom / ZOOM_STEP)} />
        <button type="button" className="tool zoom-label" data-testid="zoom" title="Reset zoom" onClick={() => props.onZoom(1)}>{`${Math.round(scale * 100)}%`}</button>
        <IconButton icon="zoomIn" label="Zoom in" testId="zoom-in" onClick={() => props.onZoom(zoom * ZOOM_STEP)} />
        <IconButton icon="fit" label="Fit width to window" testId="fit" pressed={fit} onClick={() => props.onFit(!fit)} />
        <IconButton icon="grid" label={props.grid ? 'Hide grid' : 'Show grid'} testId="show-grid" pressed={props.grid} onClick={() => props.onGrid(!props.grid)} />
      </div>
      <span className="grow" />
      <div className="tool-group">
        <IconButton icon="undo" label="Undo" testId="undo" disabled={!props.canUndo} onClick={props.onUndo} />
        <IconButton icon="redo" label="Redo" testId="redo" disabled={!props.canRedo} onClick={props.onRedo} />
        <IconButton icon="panelRight" label={props.rightPanel ? 'Hide side panel' : 'Show side panel'} testId="toggle-right" pressed={props.rightPanel} onClick={() => props.onRightPanel(!props.rightPanel)} />
      </div>
      <button type="button" className="btn ghost" data-testid="preview" onClick={props.onPreview}><Icon name="play" size={14} />Preview</button>
      <button type="button" className="btn primary" data-testid="download" onClick={props.onDownload}><Icon name="download" size={14} />Download</button>
    </div>
  );
}
