/**
 * "Turn into…": change a block into any other kind. The button shows what the block is now; the popover lists every
 * kind in the Add palette's groups, says what each is for, and warns on a tile when turning into it drops content.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { addKindOf, convertBlock } from '../model/convert';
import type { DocBlock } from '../model/doc';
import { PALETTE, matchesSearch, paletteItem, type AddKind, type PaletteItem } from '../model/labels';
import { Icon } from './icons';
import { PaletteTile } from './PaletteTile';

export interface TurnIntoProps {
  block: DocBlock;
  onConvert(block: DocBlock): void;
}

interface Group {
  name: string;
  items: readonly PaletteItem[];
}

function visibleGroups(query: string): Group[] {
  return PALETTE.map((g) => ({ name: g.name, items: g.items.filter((item) => matchesSearch(item, query)) })).filter((g) => g.items.length > 0);
}

function lossNote(losses: string[]): string | undefined {
  if (losses.length === 0) return undefined;
  return losses.length === 1 ? losses[0] : `${losses[0]} (+${losses.length - 1} more)`;
}

/** Arrow keys move between the kinds in the list; Home and End jump to the ends. */
function moveFocus(e: ReactKeyboardEvent<HTMLDivElement>, list: HTMLElement | null): void {
  const step = { ArrowUp: -1, ArrowDown: 1, Home: -Infinity, End: Infinity }[e.key];
  if (step === undefined || list === null) return;
  const tiles = [...list.querySelectorAll<HTMLButtonElement>('button.palette-item')];
  const at = tiles.findIndex((t) => t === document.activeElement);
  if (at < 0) return;
  e.preventDefault();
  if (at === 0 && step === -1) list.parentElement?.querySelector<HTMLInputElement>('input')?.focus();
  else tiles[Math.min(tiles.length - 1, Math.max(0, at + step))]?.focus();
  e.stopPropagation();
}

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e: MouseEvent): void => {
      if (ref.current && e.target instanceof Node && !ref.current.contains(e.target)) close();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open, close]);
  return ref;
}

interface PopoverProps extends TurnIntoProps {
  current: AddKind;
  close(refocus: boolean): void;
}

function Popover({ block, current, onConvert, close }: PopoverProps) {
  const [query, setQuery] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const groups = useMemo(() => visibleGroups(query), [query]);
  const results = useMemo(() => new Map(PALETTE.flatMap((g) => g.items).map((item) => [item.kind, convertBlock(block, item.kind)])), [block]);
  const pick = (kind: AddKind): void => {
    const result = results.get(kind);
    close(true);
    if (result !== undefined && kind !== current) onConvert(result.block);
  };
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close(true);
    } else moveFocus(e, list.current);
  };
  return (
    <div className="turn-popover" role="dialog" aria-label="Turn this block into" data-testid="turn-into-popover" onKeyDown={onKey}>
      <input
        className="input search" type="search" placeholder="Search kinds" aria-label="Search kinds" autoFocus value={query}
        data-testid="turn-into-search"
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          const first = groups[0]?.items[0];
          if (e.key === 'Enter' && first !== undefined) {
            // Without this the Enter also presses the "Turn into…" button that takes the focus, opening it again.
            e.preventDefault();
            pick(first.kind);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            e.stopPropagation();
            list.current?.querySelector<HTMLButtonElement>('button.palette-item')?.focus();
          }
        }}
      />
      <p className="hint">Your words move into the new kind. A warning shows what would not fit.</p>
      <div className="turn-list" ref={list}>
        {groups.length === 0 && <p className="hint">No kind matches “{query}”.</p>}
        {groups.map((g) => (
          <section key={g.name} className="palette-group">
            <h3 className="palette-title">{g.name}</h3>
            <div className="palette-grid">
              {g.items.map((item) => {
                const losses = item.kind === current ? [] : results.get(item.kind)?.losses ?? [];
                return (
                  <PaletteTile
                    key={item.kind} item={item} data-testid={`turn-into-${item.kind}`}
                    className={item.kind === current ? 'current' : losses.length > 0 ? 'lossy' : undefined}
                    note={item.kind === current ? 'Current' : lossNote(losses)}
                    title={losses.length > 0 ? losses.join('\n') : undefined}
                    aria-current={item.kind === current ? 'true' : undefined}
                    onClick={() => pick(item.kind)}
                  />
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

export function TurnInto({ block, onConvert }: TurnIntoProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const current = addKindOf(block);
  const item = paletteItem(current);
  const close = useCallback((refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  }, []);
  const ref = useOutside(open, useCallback(() => close(false), [close]));
  return (
    <div className="turn-into" ref={ref}>
      <button
        ref={button} type="button" className="turn-button" data-testid="turn-into" aria-haspopup="dialog" aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="palette-glyph" aria-hidden="true">{item?.glyph}</span>
        <span className="turn-current">
          <span className="palette-label">{item?.label ?? current}</span>
          <span className="palette-desc">Turn into…</span>
        </span>
        <Icon name="chevron" />
      </button>
      {open && <Popover block={block} current={current} onConvert={onConvert} close={close} />}
    </div>
  );
}
