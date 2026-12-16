/**
 * Edits the Block tab makes to a form (SPEC 2.5, Forms): new fields and sections, a field's type, and the rules
 * of an "Only show when…" condition. Each returns a whole new form, so the tab can make it one undo step.
 */
import type { FormFieldType } from '@layout-synth/layout';
import {
  fieldsBefore, firstRule, freshId, isField, isSection, opsFor, optionsOf, readEntries,
  type Condition, type Entry, type Field, type Form, type Op, type Rule,
} from './formLogic';

const CHOICE: readonly FormFieldType[] = ['radio', 'dropdown', 'checkboxes'];
export const hasOptions = (type: FormFieldType): boolean => CHOICE.includes(type);
export const takesPlaceholder = (type: FormFieldType): boolean => !hasOptions(type) && type !== 'yesno';

const usedIds = (form: Form) => new Set(form.fields.flatMap((e) => (typeof e === 'string' ? [] : [e.id])));

/** A rule on `field` with `op` (its first op by default) and a value that op takes. */
export function ruleFor(field: Field, op: Op = opsFor(field.type)[0] ?? 'answered'): Rule {
  if (op === 'answered' || op === 'empty') return { field: field.id, op };
  if (field.type === 'number') return { field: field.id, op, value: 0 };
  const first = optionsOf(field)[0];
  if (op === 'any-of') return { field: field.id, op, value: first === undefined ? [] : [first] };
  return { field: field.id, op, value: first ?? 'yes' };
}

/** The form with its label strings read as fields, so an entry can take a type or a condition. */
export const richForm = <F extends Form>(form: F): F => ({ ...form, fields: readEntries(form.fields) });

export function replaceEntry<F extends Form>(form: F, index: number, entry: Entry): F {
  return { ...form, fields: form.fields.map((e, i) => (i === index ? entry : e)) };
}

/** The form with a new short text field at the end. */
export function addField<F extends Form>(form: F): F {
  const rich = richForm(form);
  const id = freshId('Question', usedIds(rich), rich.fields.length + 1);
  return { ...rich, fields: [...rich.fields, { id, type: 'short', label: 'Question' }] };
}

/** The form with a new section at the end, holding one field (a section is never empty). */
export function addSection<F extends Form>(form: F): F {
  const rich = richForm(form);
  const ids = usedIds(rich);
  const id = freshId('More details', ids, rich.fields.length + 1);
  const field = freshId('Details', new Set([...ids, id]), rich.fields.length + 2);
  return { ...rich, fields: [...rich.fields, { id, section: 'More details' }, { id: field, type: 'short', label: 'Details' }] };
}

function fits(rule: Rule, field: Field): boolean {
  if (!opsFor(field.type).includes(rule.op)) return false;
  if (rule.value === undefined || field.type === 'number') return rule.value === undefined || typeof rule.value === 'number';
  if (!hasOptions(field.type) && field.type !== 'yesno') return typeof rule.value === 'string';
  const options = optionsOf(field).map((o) => o.toLowerCase());
  const values = Array.isArray(rule.value) ? rule.value : [rule.value];
  return values.every((v) => typeof v === 'string' && options.includes(v.toLowerCase()));
}

function repairRules(entry: Entry, field: Field): Entry {
  if (typeof entry === 'string' || !entry.when) return entry;
  const rules = entry.when.rules.map((r) => (r.field === field.id && !fits(r, field) ? ruleFor(field) : r));
  return { ...entry, when: { ...entry.when, rules } };
}

/** The form with entry `index` replaced by `field`; rules on it that its new type or options cannot hold start over. */
export function changeField<F extends Form>(form: F, index: number, field: Field): F {
  const next = replaceEntry(form, index, field);
  return { ...next, fields: next.fields.map((e, i) => (i > index ? repairRules(e, field) : e)) };
}

/** The field with another type: choice types get two options to start with, others lose theirs. */
export function withType(field: Field, type: FormFieldType): Field {
  const { options, placeholder, ...rest } = field;
  const next: Field = { ...rest, type };
  if (hasOptions(type)) next.options = options && options.length >= 2 ? options : ['Option 1', 'Option 2'];
  if (takesPlaceholder(type) && placeholder !== undefined) next.placeholder = placeholder;
  return next;
}

/** The entry with condition `when`, or with none. */
export function withWhen(entry: Field | Section, when: Condition | undefined): Field | Section {
  const { when: _old, ...rest } = entry;
  return when === undefined || when.rules.length === 0 ? rest : { ...rest, when };
}

type Section = Exclude<Entry, string | Field>;

/** The field a rule on entry `index` may name, by id. */
export function ruleField(form: Form, index: number, id: string): Field | undefined {
  return fieldsBefore(form, index).find((f) => f.id === id);
}

/** Whether entry `index` can take a condition: some field comes before it. */
export const canCondition = (form: Form, index: number): boolean => firstRule(form, index) !== undefined;

export { isField, isSection };
