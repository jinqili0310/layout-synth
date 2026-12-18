/**
 * The side panel's repeated items (R51, docs/editor/panel.md): buttons, Help links, social links and form questions.
 * Each item is one summary row (its name, where it goes or what it is, a warning mark when it needs fixing, and
 * small icon-only actions on the right) that opens in place to its fields. At most one item of a list is open; a new
 * item opens at once. What is open is the panel's own state: it is never saved and never an undo step.
 */
import { useId, useState, type ReactNode } from 'react';
import { Icon } from './icons';

export interface OpenItem<K> {
  open: K | null;
  /** Opens `key`, or closes it when it is open. */
  toggle(key: K): void;
  /** Opens `key` (null closes every item). */
  show(key: K | null): void;
}

/** Which item of a list is open; it starts closed and closes again when `scope` (say, the block's id) changes. */
export function useOpenItem<K>(scope: string): OpenItem<K> {
  const [state, setState] = useState<{ scope: string; key: K | null }>({ scope, key: null });
  const open = state.scope === scope ? state.key : null;
  const show = (key: K | null): void => setState({ scope, key });
  return { open, show, toggle: (key) => show(open === key ? null : key) };
}

/** The open index after the item at `removed` is taken out of a list keyed by index. */
export function afterRemove(open: number | null, removed: number): number | null {
  if (open === null || open === removed) return null;
  return open > removed ? open - 1 : open;
}

export interface ItemRowProps {
  /** The row's test id; the summary's is `${testId}-summary` unless `summaryTestId` says otherwise. */
  testId: string;
  summaryTestId?: string;
  /** An extra class of the row, such as a form's section. */
  className?: string;
  /** data-* attributes of the row, without the prefix. */
  data?: Readonly<Record<string, string>>;
  /** A small picture before the title, such as a social platform's mark. */
  icon?: ReactNode;
  title: string;
  /** Shown when the title is empty, in muted type. */
  placeholder?: string;
  /** What the item does: where a button goes, a field's type. */
  detail?: ReactNode;
  /** Set when the item needs fixing: shown as a warning mark whose title says why. */
  warn?: string;
  open: boolean;
  onToggle(): void;
  /** Icon-only buttons on the right of the summary (ItemAction). */
  actions?: ReactNode;
  /** A drag handle on the left of the summary, for a list that is reordered by dragging (useDragList.ts). */
  handle?: ReactNode;
  children: ReactNode;
}

export function ItemRow({ testId, summaryTestId, className, data, icon, title, placeholder, detail, warn, open, onToggle, actions, handle, children }: ItemRowProps) {
  const body = useId();
  const attrs = Object.fromEntries(Object.entries(data ?? {}).map(([k, v]) => [`data-${k}`, v]));
  const shown = title.trim() !== '' ? title : placeholder ?? 'Untitled';
  return (
    <li className={`item-row${className ? ` ${className}` : ''}${open ? ' open' : ''}${warn ? ' warn' : ''}`} data-testid={testId} data-open={open} {...attrs}>
      <div className="item-head">
        {handle}
        <button type="button" className="item-summary" aria-expanded={open} aria-controls={body} data-testid={summaryTestId ?? `${testId}-summary`} title={open ? 'Close' : 'Edit'} onClick={onToggle}>
          {icon}
          <span className="item-text">
            <span className={`item-title${title.trim() === '' ? ' empty' : ''}`}>{shown}</span>
            {detail !== undefined && <span className="item-detail">{detail}</span>}
          </span>
          {warn && <span className="item-warn" role="img" aria-label={warn} title={warn}><Icon name="warning" size={13} /></span>}
          <span className="item-chevron" aria-hidden="true"><Icon name="chevron" size={14} /></span>
        </button>
        {actions && <div className="item-actions">{actions}</div>}
      </div>
      {open && <div className="item-body" id={body}>{children}</div>}
    </li>
  );
}

export interface ItemActionProps {
  icon: 'up' | 'down' | 'close';
  label: string;
  testId?: string;
  disabled?: boolean;
  onClick(): void;
}

/** A small icon-only button of a summary row, named by its aria-label. */
export function ItemAction({ icon, label, testId, disabled, onClick }: ItemActionProps) {
  return (
    <button type="button" className={`item-action${icon === 'close' ? ' remove' : ''}`} aria-label={label} title={label} data-testid={testId} disabled={disabled} onClick={onClick}>
      <Icon name={icon} size={icon === 'close' ? 13 : 12} />
    </button>
  );
}

/** The list's "+ Add …" control, set apart from the rows above it. */
export function ItemAdd({ children }: { children: ReactNode }) {
  return <div className="item-add">{children}</div>;
}
