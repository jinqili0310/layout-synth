/**
 * The "Try another layout" picker: a dialog with the section's layouts as small previews, each the solver's own
 * result drawn with the page's theme, fonts and pictures at the canvas's width (PageBoxes), cropped to a fixed
 * height. Arrow keys move between them, Enter or a click picks, Escape or Cancel closes; focus stays in the
 * dialog and goes back to the button that opened it. The option under the pointer, or the focused one, is shown
 * on the canvas itself (useLayoutPicker `preview`); leaving the list shows the focused one again.
 */
import { memo, useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import type { SectionTone } from '../model/doc';
import { drawnRect } from '../model/geometry';
import type { Placeholder } from '../model/page';
import { PAGE_PADDING } from '../export/types';
import type { Pack } from '../theme/packs';
import { PageBoxes } from './PageBoxes';
import type { LayoutPicker as Picker, PickerOption } from './useLayoutPicker';

/** Preview width and the most height a preview shows, in screen pixels. */
const PREVIEW_WIDTH = 216;
const PREVIEW_MAX_HEIGHT = 190;
const noop = (): void => undefined;

/** The option's section boxes as the canvas draws them, for the e2e: `id:left,top,width,height;…`. */
const boxesData = (option: PickerOption): string => option.boxes.map((b) => {
  const r = drawnRect(b);
  return `${b.id}:${r.left},${r.top},${r.width},${r.height}`;
}).join(';');

export interface LayoutPickerProps {
  name: string;
  picker: Picker;
  pack: Pack;
  tone: SectionTone;
  tones: ReadonlyMap<string, SectionTone>;
  placeholders: ReadonlyMap<string, Placeholder>;
  captions: ReadonlyMap<string, Placeholder>;
  width: number;
  /** The preview layer's last switch, from asking for a frame to drawing it, in ms. */
  switchMs?: number;
  /** The button that opened the picker, which gets focus back when it closes. */
  opener: RefObject<HTMLElement | null>;
}

type ThumbProps = Pick<LayoutPickerProps, 'pack' | 'tone' | 'tones' | 'placeholders' | 'captions' | 'width'> & { option: PickerOption };

/** Memoised: switching the canvas preview re-renders the picker, but no option's picture changes. */
const Thumb = memo(function Thumb({ option, pack, tone, tones, placeholders, captions, width }: ThumbProps) {
  const scale = PREVIEW_WIDTH / width;
  const top = Math.min(...option.boxes.map((b) => b.y));
  const bottom = Math.max(...option.boxes.map((b) => b.y + b.height));
  const pad = PAGE_PADDING / 2;
  const height = Math.min(bottom - top + 2 * pad, PREVIEW_MAX_HEIGHT / scale);
  return (
    <div className="picker-thumb" style={{ width: PREVIEW_WIDTH, height: Math.ceil(height * scale) }} aria-hidden="true">
      <div className="lp-page" data-theme={pack.id} style={{ width, height, transform: `scale(${scale})` }}>
        <div className={`lp-band lp-tone-${tone}`} style={{ top: 0, height }} />
        <div className="lp-content" style={{ top: pad - top }}>
          <PageBoxes boxes={option.boxes} blocks={option.blocks} placeholders={placeholders} captions={captions} editingId={undefined} tones={tones} pack={pack} onSelect={noop} onEdit={noop} onEditNow={noop} onGrab={noop} />
        </div>
      </div>
    </div>
  );
});

/** Tab and Shift+Tab go round the dialog's focusable elements. */
function trapTab(e: KeyboardEvent<HTMLElement>): void {
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"]')];
  const first = items[0];
  const last = items[items.length - 1];
  if (!first || !last) return;
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

const STEPS: Record<string, (i: number, n: number) => number> = {
  ArrowRight: (i, n) => Math.min(n - 1, i + 1), ArrowDown: (i, n) => Math.min(n - 1, i + 1),
  ArrowLeft: (i) => Math.max(0, i - 1), ArrowUp: (i) => Math.max(0, i - 1),
  Home: () => 0, End: (_i, n) => n - 1,
};

function statusOf({ options, pending, checking, total }: Picker): string {
  const layouts = `${options.length} ${options.length === 1 ? 'layout' : 'layouts'}`;
  if (pending > 0) return `Finding layouts… ${total - pending} of ${total} solved`;
  return checking > 0 ? `${layouts} · verifying ${checking} more…` : layouts;
}

function PickerHead({ name, picker }: { name: string; picker: Picker }) {
  return (
    <div className="picker-head">
      <h2 id="picker-title">{`Layouts for ${name}`}</h2>
      <span className="picker-status" role="status" data-testid="variant-status" data-pending={picker.pending} data-checking={picker.checking}>{statusOf(picker)}</span>
    </div>
  );
}

const ms = (value: number | undefined): number | undefined => (value === undefined ? undefined : Math.round(value));

/** The listbox's arrow, Home, End, Enter and Space keys, and the dialog's Escape and Tab. */
function usePickerKeys(picker: Picker, at: number, list: RefObject<HTMLDivElement | null>) {
  const { options } = picker;
  const onList = (e: KeyboardEvent<HTMLDivElement>): void => {
    const step = STEPS[e.key];
    const chosen = options[at];
    if (step) {
      e.preventDefault();
      list.current?.querySelectorAll<HTMLElement>('[role=option]')[step(at, options.length)]?.focus();
    } else if ((e.key === 'Enter' || e.key === ' ') && chosen) {
      e.preventDefault();
      picker.pick(chosen);
    }
  };
  const onDialog = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'Escape') {
      e.preventDefault();
      picker.cancel();
    } else if (e.key === 'Tab') trapTab(e);
  };
  return { onList, onDialog };
}

interface OptionRowProps extends Omit<LayoutPickerProps, 'name' | 'opener' | 'switchMs'> {
  option: PickerOption;
  active: boolean;
  onFocus(): void;
}

function OptionRow({ option, active, onFocus, picker, ...look }: OptionRowProps) {
  return (
    <div
      role="option" tabIndex={active ? 0 : -1} aria-selected={active} className={active ? 'picker-option on' : 'picker-option'}
      data-testid="variant-option" data-key={option.option.key} data-label={option.label} data-current={option.current ? 'true' : undefined}
      data-violations={option.violations} data-ms={Math.round(option.ms)} data-boxes={boxesData(option)}
      onClick={() => picker.pick(option)} onFocus={onFocus} onMouseEnter={() => picker.preview(option)}
    >
      <Thumb option={option} {...look} />
      <span className="picker-label">{option.label}{option.current && <span className="picker-current"> · Current</span>}</span>
    </div>
  );
}

export function LayoutPicker({ name, picker, opener, switchMs, ...look }: LayoutPickerProps) {
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const { options, pending } = picker;
  const at = Math.min(active, Math.max(0, options.length - 1));
  useEffect(() => {
    list.current?.querySelector<HTMLElement>('[role=option]')?.focus();
    const back = opener.current;
    return () => back?.focus();
  }, [opener]);
  const { onList, onDialog } = usePickerKeys(picker, at, list);
  const focus = (i: number): void => {
    setActive(i);
    picker.preview(options[i]);
  };

  return (
    <div className="picker-backdrop" data-testid="picker-backdrop" onMouseDown={(e) => e.target === e.currentTarget && picker.cancel()}>
      <div className="layout-picker" role="dialog" aria-modal="true" aria-labelledby="picker-title" data-testid="layout-picker" data-ready-ms={ms(picker.readyMs)} data-all-ms={ms(picker.allMs)} data-switch-ms={switchMs?.toFixed(1)} onKeyDown={onDialog}>
        <PickerHead name={name} picker={picker} />
        <div className="picker-list" role="listbox" ref={list} aria-label={`Layouts for the section ${name}`} aria-busy={pending > 0} data-testid="variant-list" onKeyDown={onList} onMouseLeave={() => picker.preview(options[at])}>
          {options.map((option, i) => <OptionRow key={option.option.key} option={option} active={i === at} onFocus={() => focus(i)} picker={picker} {...look} />)}
          {pending > 0 && <div className="picker-loading" aria-hidden="true" data-testid="variant-loading"><span className="picker-spinner" />Solving…</div>}
        </div>
        {pending === 0 && options.length < 2 && <p className="picker-note">The solver finds no other layout for this section at this width.</p>}
        <div className="picker-foot">
          <button type="button" className="btn" data-testid="variant-cancel" onClick={picker.cancel}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
