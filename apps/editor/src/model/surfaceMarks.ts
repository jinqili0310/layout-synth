/**
 * The marks of the surface kinds (SPEC 2.5 "Surfaces"): a card or price is a panel padded alike on all four
 * sides, its accent edge its top border, following the rounded corners (page.css `--lp-edge`, set per Look); a footer is its
 * section's own colour, with its columns where the solver put them on the grid. compositeMarks.ts calls these.
 */
import type { PartBox } from '@layout-synth/layout';
import { lineMarks, plate, shape, SURFACE_PAD, type Ctx } from './markHelpers';

type Parts = ReadonlyMap<string, PartBox>;
const DOT = 6;

function linesOf(c: Ctx, parts: Parts, prefix: string, cls: string): void {
  for (const [role, box] of parts) if (role === prefix || role.startsWith(`${prefix}-`)) lineMarks(c, box, cls);
}

/** A hairline across the inner width of a surface, in the middle of a `space(1)` part. */
function innerRule(c: Ctx, box: PartBox | undefined, pad: number): void {
  if (box) shape(c, 'lc-divider', pad, box.top + Math.floor(box.height / 2), c.width - 2 * pad, 1);
}

export function cardMarks(c: Ctx, parts: Parts, icon: string | undefined): void {
  plate(c, 'lc-card', 0, 0, c.width, c.height);
  const title = parts.get('title');
  if (icon !== undefined && title) shape(c, `lc-icon lc-icon-${icon}`, SURFACE_PAD * c.size, title.top, c.L, c.L);
  linesOf(c, parts, 'title', 'lc-title');
  linesOf(c, parts, 'text', 'lc-muted');
}

export function priceMarks(c: Ctx, parts: Parts, display: (box: PartBox, cls: string) => void): void {
  plate(c, 'lc-card', 0, 0, c.width, c.height);
  linesOf(c, parts, 'plan', 'lc-title');
  const amount = parts.get('amount');
  if (amount) display(amount, 'lc-big');
  linesOf(c, parts, 'period', 'lc-muted');
  innerRule(c, parts.get('rule'), SURFACE_PAD * c.size);
  for (const [role, box] of parts) {
    if (!role.startsWith('feature-')) continue;
    shape(c, 'lc-check', (SURFACE_PAD + 0.5) * c.size - DOT / 2, box.top + c.L / 2 - DOT / 2, DOT, DOT);
    lineMarks(c, box, 'lc-feature');
  }
}

const COLUMN_CLASS: Readonly<Record<string, string>> = {
  brand: 'lc-title lc-footer-brand', text: 'lc-muted', 'link-title': 'lc-title lc-footer-head', 'help-title': 'lc-title lc-footer-head',
};

/** Which footer link a role draws: menu links first, then Help links; undefined for any other part. */
function linkIndex(role: string, links: number): number | undefined {
  const [name, index] = role.split('-');
  if (index === undefined || index === 'title') return undefined;
  if (name === 'link') return Number(index);
  return name === 'help' ? links + Number(index) : undefined;
}

/** One column of a footer: its parts' lines, moved to the column's place in the box. */
function columnMarks(c: Ctx, column: NonNullable<PartBox['columns']>[number], top: number, links: number): void {
  const inner: Ctx = { ...c, width: column.width, out: [] };
  for (const box of column.boxes) {
    const item = linkIndex(box.part.role, links);
    const before = inner.out.length;
    lineMarks(inner, box, item === undefined ? (COLUMN_CLASS[box.part.role] ?? 'lc-muted') : 'lc-footer-link');
    if (item !== undefined) for (const mark of inner.out.slice(before)) mark.item = item;
  }
  for (const mark of inner.out) c.out.push({ ...mark, left: mark.left + column.left, top: mark.top + top + column.top });
}

export function footerMarks(c: Ctx, parts: Parts, links: number): void {
  const columns = parts.get('columns');
  for (const column of columns?.columns ?? []) columnMarks(c, column, columns?.top ?? 0, links);
  innerRule(c, parts.get('rule'), 0);
  linesOf(c, parts, 'note', 'lc-muted lc-footer-note');
}
