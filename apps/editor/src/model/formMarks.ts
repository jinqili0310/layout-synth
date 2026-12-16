/**
 * What a form box draws (SPEC 2.5, Forms), from the solver's part layout: a label string as a label over a text
 * box, and a field as its label, its help line and its control (a box, option lines with a dot or a tick box, or
 * Yes and No chips). A section draws a rule in its band and its title. Each control mark carries its field id,
 * so a page can turn it into a real input.
 */
import type { FormBlock, FormField, PartBox } from '@layout-synth/layout';
import { isFieldEntry } from './formRoles';
import { chipBoxes, lineMarks, shape, type Ctx } from './markHelpers';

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
  c.out.push({ cls, left: 0.05 * c.size, top: box.top + (c.L - dot) / 2, width: dot, height: dot, field: field.id, option: field.options?.[k] ?? '' });
  lineMarks(c, box, 'lc-option');
}

function fieldMarks(c: Ctx, parts: Parts, field: FormField): void {
  const label = parts.get(`label-${field.id}`);
  if (label) lineMarks(c, label, 'lc-field-label');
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
      const title = parts.get(`section-${entry.id}`);
      if (title) lineMarks(c, title, 'lc-title lc-section');
    }
  });
}
