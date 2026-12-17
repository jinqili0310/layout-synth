/** The text of each part of a form box (SPEC 2.5, Forms), by its role. */
import type { FormBlock, FormField } from '@layout-synth/layout';

type Rich = Exclude<FormBlock['fields'][number], string>;

export const isFieldEntry = (entry: Rich): entry is FormField => !('section' in entry);

function entryById(block: FormBlock, id: string): Rich | undefined {
  for (const entry of block.fields) if (typeof entry !== 'string' && entry.id === id) return entry;
  return undefined;
}

/** The text of a form part's role: `label-<id>`, `help-<id>`, `section-<id>` or `option-<id>-<k>` (ids may hold dashes). */
export function formRoleText(block: FormBlock, role: string): string {
  if (role === 'title') return block.title;
  const cut = role.indexOf('-');
  const kind = role.slice(0, cut);
  const rest = role.slice(cut + 1);
  if (kind === 'option') {
    const at = rest.lastIndexOf('-');
    const entry = entryById(block, rest.slice(0, at));
    return entry && isFieldEntry(entry) ? entry.options?.[Number(rest.slice(at + 1))] ?? '' : '';
  }
  const entry = entryById(block, rest);
  if (!entry) return '';
  if (!isFieldEntry(entry)) return kind === 'section' ? entry.section : '';
  if (kind === 'label') return entry.required === true ? `${entry.label} *` : entry.label;
  return kind === 'help' ? entry.help ?? '' : '';
}
