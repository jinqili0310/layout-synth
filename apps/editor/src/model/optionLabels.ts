/**
 * The picker's list (variants.ts gives the candidates): each option's section boxes as the solver placed them,
 * options that lay out exactly like an earlier one left out, and a short plain-language label for each. A style
 * is called by its name; any other layout is described by its first row with a picture (or with several boxes),
 * in fixed rules, so the same layout always gets the same label.
 */
import { STYLE_LABELS, type SectionStyle } from '@layout-synth/layout';
import type { PlacedBox } from './geometry';
import type { LayoutOption } from './variants';

export interface SolvedOption {
  option: LayoutOption;
  /** The section's boxes at the picker's width. */
  boxes: readonly PlacedBox[];
}

export interface ShownOption extends SolvedOption {
  label: string;
  current: boolean;
}

/** The section's geometry, relative to its top: two options with the same signature look the same. */
export function layoutSignature(boxes: readonly PlacedBox[]): string {
  const top = Math.min(...boxes.map((b) => b.y));
  return boxes.map((b) => `${b.id}@${b.x},${b.y - top},${b.width}x${b.height}${b.drawn ? `/${b.drawn.x},${b.drawn.width}` : ''}`).join(';');
}

/** The boxes in rows, top to bottom, each row left to right. */
function rowsOf(boxes: readonly PlacedBox[]): PlacedBox[][] {
  const rows = new Map<number, PlacedBox[]>();
  for (const box of boxes) rows.set(box.y, [...(rows.get(box.y) ?? []), box]);
  return [...rows.entries()].sort(([a], [b]) => a - b).map(([, row]) => [...row].sort((a, b) => a.x - b.x));
}

export function rowCount(boxes: readonly PlacedBox[]): number {
  return rowsOf(boxes).length;
}

const across = (n: number): string => (n === 2 ? 'Side by side' : `${n} across`);

/** A layout in words: where its pictures sit, how many boxes share a row, or that it is stacked. */
export function describeLayout(boxes: readonly PlacedBox[]): string {
  const rows = rowsOf(boxes);
  const shared = rows.filter((row) => row.length > 1);
  if (shared.length === 0) {
    const widest = Math.max(0, ...boxes.map((b) => b.width));
    const wide = boxes.some((b) => b.kind === 'image' && b.width === widest) && boxes.some((b) => b.kind !== 'image' && b.kind !== 'heading' && b.width < widest);
    return wide ? 'Wide picture' : 'Stacked';
  }
  const pictured = shared.filter((row) => row.length === 2 && row.some((b) => b.kind === 'image') && !row.every((b) => b.kind === 'image'));
  const sides = pictured.map((row) => (row[0]?.kind === 'image' ? 'left' : 'right'));
  if (sides.length > 1 && sides.every((side, i) => i === 0 || side !== sides[i - 1])) return 'Zigzag';
  const widest = Math.max(...shared.map((row) => row.length));
  if (widest === 2 && sides[0]) return sides[0] === 'left' ? 'Picture left' : 'Picture right';
  return across(widest);
}

/** Whether a style's layout is what its name says: the solver may find its hints too costly (SPEC 2.6). */
function keepsItsWord(style: SectionStyle, boxes: readonly PlacedBox[]): boolean {
  if (style === 'stacked' || style === 'banner') return true;
  const rows = rowsOf(boxes).filter((row) => row.length > 1);
  if (rows.length === 0) return false;
  const side = (row: PlacedBox[]): string | undefined => (row.length === 2 && row.some((b) => b.kind === 'image') ? (row[0]?.kind === 'image' ? 'left' : 'right') : undefined);
  if (style === 'picture-left') return rows.every((row) => side(row) !== 'right');
  if (style === 'picture-right') return rows.every((row) => side(row) !== 'left');
  return true;
}

function labelOf(option: LayoutOption, current: boolean, style: SectionStyle | undefined, boxes: readonly PlacedBox[]): string {
  if (option.label) return option.label;
  const named = option.style ?? (current ? style : undefined);
  return named ? STYLE_LABELS[named] : describeLayout(boxes);
}

/**
 * The options to show, in the given order, without those that lay out like an earlier one (the current layout
 * comes first, so it is never the one left out) and styles the solver did not follow. Labels are made unique:
 * first by adding the row count, then a number. Arrangements of the top and the bottom of every page are kept even
 * where they lay out alike (every bar is compact on a phone), since each is a setting of its own.
 */
export function distinctOptions<T extends SolvedOption>(solved: readonly T[], style: SectionStyle | undefined): (T & ShownOption)[] {
  const seen = new Set<string>();
  const labels = new Set<string>();
  const out: (T & ShownOption)[] = [];
  for (const entry of solved) {
    if (entry.boxes.length === 0 || (entry.option.style && !keepsItsWord(entry.option.style, entry.boxes))) continue;
    const signature = `${entry.option.arrangement ?? ''}|${layoutSignature(entry.boxes)}`;
    if (seen.has(signature)) continue;
    seen.add(signature);
    const current = entry.option.key === 'current';
    const label = uniqueLabel(labelOf(entry.option, current, style, entry.boxes), rowCount(entry.boxes), labels);
    labels.add(label);
    out.push({ ...entry, label, current });
  }
  return out;
}

function uniqueLabel(label: string, rows: number, used: ReadonlySet<string>): string {
  if (!used.has(label)) return label;
  const withRows = `${label} · ${rows} ${rows === 1 ? 'row' : 'rows'}`;
  if (!used.has(withRows)) return withRows;
  let n = 2;
  while (used.has(`${label} (${n})`)) n++;
  return `${label} (${n})`;
}
