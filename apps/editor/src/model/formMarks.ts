/**
 * What a form box draws (SPEC 2.5, Forms), from the solver's part layout: a label string as a label over a text
 * box, and a field as its label, its help line and its control (a box, option lines with a dot or a tick box, or
 * Yes and No chips). A section draws a rule in its band and its title. Each control mark carries its field id,
 * so a page can turn it into a real input.
 */
import type { FormBlock, FormField, PartBox } from '@layout-synth/layout';
import { isFieldEntry } from './formRoles';
import { conditionText } from './formLogic';
import { chipBoxes, lineMarks, shape, type Ctx, type Mark } from './markHelpers';

type Parts = ReadonlyMap<string, PartBox>;
/** A legacy label string: its label and a one-line text box (the same marks as before fields had types). */
export function legacyFieldRow(c: Ctx, top: number, label: string): void {
  c.out.push({ cls: 'lc-field-label', left: 0, top, width: c.width, height: c.L, text: label });
  shape(c, 'lc-field', 0, top + c.L * 1.1, c.width, c.L * 1.6);
}

function control(c: Ctx, field: FormField, box: PartBox): void {
  if (field.type === 'yesno') {
    for (const chip of chipBoxes(c, box)) {
      c.out.push({ cls: 'lc-chip lc-choice', left: chip.left, top: chip.top + c.L * 0.2, width: chip.width, height: chip.height - c.L * 0.4, text: chip.label, field: field.id, option: chip.label });
    }
    return;
  }
  const cls = field.type === 'long' ? 'lc-field lc-field-long' : field.type === 'dropdown' ? 'lc-field lc-field-select' : 'lc-field';
  c.out.push({ cls, left: 0, top: box.top + c.L * 0.2, width: c.width, height: box.height - c.L * 0.4, field: field.id });
}

function option(c: Ctx, field: FormField, box: PartBox, k: number): void {
  const dot = Math.round(0.75 * c.size);
  const cls = field.type === 'checkboxes' ? 'lc-tick' : 'lc-dot';
  const value = field.options?.[k] ?? '';
  c.out.push({ cls, left: 0.05 * c.size, top: box.top + (c.L - dot) / 2, width: dot, height: dot, field: field.id, option: value });
  const first = c.out.length;
  lineMarks(c, box, 'lc-option');
  for (const line of c.out.slice(first)) Object.assign(line, { field: field.id, option: value });
}

/** Line marks of a part, the first one tagged with the entry it starts. */
function entryLines(c: Ctx, box: PartBox | undefined, cls: string, entry: string): void {
  if (!box) return;
  const first = c.out.length;
  lineMarks(c, box, cls);
  const mark = c.out[first];
  if (mark) mark.entry = entry;
}

function fieldMarks(c: Ctx, parts: Parts, field: FormField): void {
  entryLines(c, parts.get(`label-${field.id}`), 'lc-field-label', field.id);
  const help = parts.get(`help-${field.id}`);
  if (help) lineMarks(c, help, 'lc-muted lc-field-help');
  const box = parts.get(`control-${field.id}`);
  if (box) control(c, field, box);
  (field.options ?? []).forEach((_, k) => {
    const line = parts.get(`option-${field.id}-${k}`);
    if (line) option(c, field, line, k);
  });
}

/** The marks of a form's entries. */
export function formEntryMarks(c: Ctx, parts: Parts, block: FormBlock): void {
  block.fields.forEach((entry, i) => {
    if (typeof entry === 'string') {
      const box = parts.get(`field-${i}`);
      if (box) legacyFieldRow(c, box.top, entry);
    } else if (isFieldEntry(entry)) fieldMarks(c, parts, entry);
    else {
      const band = parts.get(`band-${entry.id}`);
      if (band) shape(c, 'lc-section-rule', 0, band.top + Math.round(c.L / 2), c.width, 1);
      entryLines(c, parts.get(`section-${entry.id}`), 'lc-title lc-section', entry.id);
    }
  });
}

/** The canvas badges of a form's conditional entries: at the top of each one's first line, its condition in words. */
export function formBadges(block: FormBlock, marks: readonly Mark[]): { top: number; text: string; entry: string }[] {
  return marks.flatMap((mark) => {
    const entry = block.fields.find((e) => typeof e !== 'string' && e.id === mark.entry);
    return entry && typeof entry !== 'string' && entry.when ? [{ top: mark.top, text: conditionText(block, entry.when), entry: entry.id }] : [];
  });
}
