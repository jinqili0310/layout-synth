/**
 * The verifier's input rules for form entries (SPEC 2.5, Forms) that a JSON Schema cannot express: unique ids,
 * options only on choice types, sections that own a field, rules that name an earlier field with a fitting value.
 */
import type { FormBlock, FormField, FormRule } from '../types';
import { isSectionEntry } from './evaluate';

/** Checks one string: undefined when it is fine, else what is wrong. */
export type TextCheck = (text: string) => string | undefined;

const CHOICE = new Set(['radio', 'dropdown', 'checkboxes']);
const TEXT = new Set(['short', 'long', 'email', 'phone', 'date']);
const fold = (text: string) => text.trim().toLowerCase();

function optionsOf(field: FormField): string[] {
  return field.type === 'yesno' ? ['Yes', 'No'] : field.options ?? [];
}

function optionsProblem(field: FormField): string | undefined {
  const options = field.options;
  if (!CHOICE.has(field.type)) return options === undefined ? undefined : `${field.id}: only radio, dropdown and checkboxes take options`;
  if (options === undefined || options.length < 2) return `${field.id}: a ${field.type} field needs 2 to 8 options`;
  return new Set(options.map(fold)).size === options.length ? undefined : `${field.id}: two options are equal ignoring case`;
}

const isOption = (field: FormField, value: unknown) => typeof value === 'string' && optionsOf(field).some((o) => fold(o) === fold(value));

/** Whether a rule's op and value agree with the type of the field it names (the SPEC's op/value table). */
function valueFits(rule: FormRule, field: FormField): boolean {
  const { op, value } = rule;
  const choice = CHOICE.has(field.type) || field.type === 'yesno';
  switch (op) {
    case 'answered': case 'empty': return value === undefined;
    case 'is': case 'is-not':
      if (field.type === 'number') return typeof value === 'number';
      if (field.type === 'checkboxes') return false;
      return choice ? isOption(field, value) : typeof value === 'string';
    case 'any-of': return choice && Array.isArray(value) && value.every((v) => isOption(field, v));
    case 'contains':
      if (field.type === 'checkboxes') return isOption(field, value);
      return TEXT.has(field.type) && typeof value === 'string';
    case 'more-than': case 'less-than': return field.type === 'number' && typeof value === 'number';
  }
}

function ruleProblem(rule: FormRule, earlier: ReadonlyMap<string, FormField>, label: TextCheck): string | undefined {
  const field = earlier.get(rule.field);
  if (!field) return `a rule names ${rule.field}, which is not a field before it`;
  if (!valueFits(rule, field)) return `the rule "${rule.field} ${rule.op}" does not fit a ${field.type} field or its value`;
  const values = typeof rule.value === 'string' ? [rule.value] : Array.isArray(rule.value) ? rule.value : [];
  for (const value of values) {
    const problem = label(value);
    if (problem !== undefined) return problem;
  }
  return undefined;
}

function fieldProblem(field: FormField, label: TextCheck, words: TextCheck): string | undefined {
  const texts = [field.label, ...(field.placeholder === undefined ? [] : [field.placeholder]), ...(field.options ?? [])];
  for (const text of texts) {
    const problem = label(text);
    if (problem !== undefined) return problem;
  }
  return (field.help === undefined ? undefined : words(field.help)) ?? optionsProblem(field);
}

function sectionsProblem(block: FormBlock): string | undefined {
  const { fields } = block;
  if (fields.every((e) => isSectionEntry(e))) return 'a form needs at least one field';
  for (const [i, entry] of fields.entries()) {
    const next = fields[i + 1];
    if (isSectionEntry(entry) && (next === undefined || isSectionEntry(next))) return `section ${entry.id} has no field`;
  }
  return undefined;
}

/** The first problem of a form's entries, or undefined. `label` checks a label, `words` a run of words. */
export function formProblem(block: FormBlock, label: TextCheck, words: TextCheck): string | undefined {
  const earlier = new Map<string, FormField>();
  const ids = new Set<string>();
  for (const entry of block.fields) {
    if (typeof entry === 'string') {
      const problem = label(entry);
      if (problem !== undefined) return problem;
      continue;
    }
    if (ids.has(entry.id)) return `duplicate field id ${entry.id}`;
    ids.add(entry.id);
    for (const rule of entry.when?.rules ?? []) {
      const problem = ruleProblem(rule, earlier, label);
      if (problem !== undefined) return problem;
    }
    const problem = isSectionEntry(entry) ? words(entry.section) : fieldProblem(entry, label, words);
    if (problem !== undefined) return problem;
    if (!isSectionEntry(entry)) earlier.set(entry.id, entry);
  }
  return sectionsProblem(block);
}
