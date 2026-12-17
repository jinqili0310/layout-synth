/**
 * Forms with conditions as the editor and a visitor's page use them (SPEC 2.5, Forms): which entries a visitor's
 * answers show, the projection the page then draws, plain words for a condition, and edits that keep every rule
 * naming an earlier field. The verifier has its own reading of the same rules; this one never checks a layout.
 */
import type { FormFieldType } from '@layout-synth/layout';
import { formOps, type Op } from './formOps';

export { opsFor, opWords, type Op } from './formOps';

export interface Rule { field: string; op: Op; value?: string | number | readonly string[] }
export interface Condition { match?: 'all' | 'any'; rules: readonly Rule[] }
export interface Field {
  id: string; type: FormFieldType; label: string; help?: string; placeholder?: string; required?: boolean; options?: readonly string[]; when?: Condition;
}
export interface Section { id: string; section: string; when?: Condition }
export type Entry = string | Field | Section;
export interface Form { fields: readonly Entry[] }

/** A visitor's answers by field id: text, or the checked options of a checkboxes field. */
export type Answers = Readonly<Record<string, string | readonly string[]>>;
type Answer = string | readonly string[] | undefined;

export const isSection = (entry: Entry): entry is Section => typeof entry !== 'string' && 'section' in entry;
export const isField = (entry: Entry): entry is Field => typeof entry !== 'string' && !('section' in entry);
export const hasConditions = (form: Form): boolean => form.fields.some((e) => typeof e !== 'string' && e.when !== undefined);

/** What an entry says: its label, or a section's title. */
export const entryLabel = (entry: Entry): string => (typeof entry === 'string' ? entry : isSection(entry) ? entry.section : entry.label);

/** The options a field offers: its own, or Yes and No. */
export const optionsOf = (field: Field): readonly string[] => (field.type === 'yesno' ? ['Yes', 'No'] : field.options ?? []);

function holds(rule: Rule, answer: Answer): boolean {
  return formOps[rule.op].holds(answer, rule.value);
}

function conditionHolds(when: Condition | undefined, answerOf: (id: string) => Answer): boolean {
  if (!when) return true;
  const results = when.rules.map((rule) => holds(rule, answerOf(rule.field)));
  return when.match === 'any' ? results.some(Boolean) : results.every(Boolean);
}

/** Whether each entry shows for these answers; a field that does not show counts as empty in later rules. */
export function shownEntries(form: Form, answers: Answers): boolean[] {
  const shown: boolean[] = [];
  const visible = new Set<string>();
  const answerOf = (id: string) => (visible.has(id) ? answers[id] : undefined);
  let sectionOn = true;
  let section = -1;
  for (const [i, entry] of form.fields.entries()) {
    if (isSection(entry)) {
      sectionOn = conditionHolds(entry.when, answerOf);
      section = i;
      shown.push(false);
      continue;
    }
    const on = sectionOn && (typeof entry === 'string' || conditionHolds(entry.when, answerOf));
    shown.push(on);
    if (on && typeof entry !== 'string') visible.add(entry.id);
    if (on && section >= 0) shown[section] = true;
  }
  return shown;
}

function withoutWhen(entry: Entry): Entry {
  if (typeof entry === 'string') return entry;
  const { when: _when, ...rest } = entry;
  return rest;
}

/** The form a page draws in one state: only its shown entries, and no conditions. */
export function projectForm<F extends Form>(form: F, shown: readonly boolean[]): F {
  return { ...form, fields: form.fields.filter((_, i) => shown[i] === true).map(withoutWhen) };
}

/** The fields before entry `index`: the only ones its rules may name. */
export function fieldsBefore(form: Form, index: number): Field[] {
  return form.fields.slice(0, index).filter(isField);
}

function labelOf(form: Form, id: string): string {
  const field = form.fields.find((e) => isField(e) && e.id === id);
  return field && isField(field) ? field.label : id;
}

function ruleWords(form: Form, rule: Rule): string {
  const value = rule.value === undefined ? '' : ` ${Array.isArray(rule.value) ? rule.value.join(', ') : String(rule.value)}`;
  return `${labelOf(form, rule.field)} ${formOps[rule.op].words}${value}`;
}

/** "Shown when Topic is Wholesale": the condition in words, for the canvas badge. */
export function conditionText(form: Form, when: Condition | undefined): string {
  if (!when) return '';
  return `Shown when ${when.rules.map((r) => ruleWords(form, r)).join(when.match === 'any' ? ' or ' : ' and ')}`;
}

const namesOf = (entry: Entry): string[] => (typeof entry === 'string' ? [] : (entry.when?.rules ?? []).map((r) => r.field));

const emptySection = (fields: readonly Entry[], i: number): boolean => {
  const entry = fields[i];
  const next = fields[i + 1];
  return entry !== undefined && isSection(entry) && (next === undefined || isSection(next));
};

/** Whether every rule names a field before it and every section holds a field. */
function ordered(fields: readonly Entry[]): boolean {
  const seen = new Set<string>();
  for (const [i, entry] of fields.entries()) {
    if (namesOf(entry).some((id) => !seen.has(id)) || emptySection(fields, i)) return false;
    if (isField(entry)) seen.add(entry.id);
  }
  return true;
}

/** The form with entry `index` moved by `delta`, or undefined when that would put a rule before its field. */
export function moveEntry<F extends Form>(form: F, index: number, delta: -1 | 1): F | undefined {
  const to = index + delta;
  const entry = form.fields[index];
  if (entry === undefined || to < 0 || to >= form.fields.length) return undefined;
  const fields = [...form.fields];
  fields.splice(index, 1);
  fields.splice(to, 0, entry);
  return ordered(fields) ? { ...form, fields } : undefined;
}

function dropRulesOn(entry: Entry, id: string): Entry {
  if (typeof entry === 'string' || !entry.when) return entry;
  const rules = entry.when.rules.filter((r) => r.field !== id);
  if (rules.length === entry.when.rules.length) return entry;
  return rules.length === 0 ? withoutWhen(entry) : { ...entry, when: { ...entry.when, rules } };
}

/**
 * The form without entry `index`; rules that named it go, and so does a condition left with no rule, and a section
 * left with no field. A removed section's fields join the section before it.
 */
export function removeEntry<F extends Form>(form: F, index: number): F {
  const entry = form.fields[index];
  const rest = form.fields.filter((_, i) => i !== index);
  const fields = entry !== undefined && isField(entry) ? rest.map((e) => dropRulesOn(e, entry.id)) : rest;
  return { ...form, fields: fields.filter((_, i) => !emptySection(fields, i)) };
}

/** Whether entry `index` may go: a form keeps at least one field. */
export function canRemove(form: Form, index: number): boolean {
  const entry = form.fields[index];
  return entry !== undefined && (isSection(entry) || form.fields.filter((e) => !isSection(e)).length > 1);
}

/** A first rule for a new condition: on the nearest earlier field, with its first option when it has options. */
export function firstRule(form: Form, index: number): Rule | undefined {
  const before = fieldsBefore(form, index);
  const choice = [...before].reverse().find((f) => optionsOf(f).length > 0);
  if (choice) return { field: choice.id, op: choice.type === 'checkboxes' ? 'contains' : 'is', value: optionsOf(choice)[0] ?? '' };
  const last = before[before.length - 1];
  return last ? { field: last.id, op: 'answered' } : undefined;
}

/** The form with one more rule on entry `index` (it cannot carry one when it is a bare label or first). */
export function addRule<F extends Form>(form: F, index: number): F {
  const entry = form.fields[index];
  const rule = firstRule(form, index);
  if (entry === undefined || typeof entry === 'string' || !rule) return form;
  const when: Condition = entry.when ? { ...entry.when, rules: [...entry.when.rules, rule] } : { rules: [rule] };
  return { ...form, fields: form.fields.map((e, i) => (i === index ? { ...entry, when } : e)) };
}

function slug(label: string): string {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32).replace(/-+$/, '');
}

/** A unique id for a new entry named `label`, among the ids already used. */
export function freshId(label: string, used: ReadonlySet<string>, position: number): string {
  const base = /^[a-z]/.test(slug(label)) ? slug(label) : `field-${position}`;
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) {
    const id = `${base.slice(0, 29)}-${n}`;
    if (!used.has(id)) return id;
  }
}

/** A legacy form's label strings as fields: short text, email for an email label, and long text for a message. */
export function readEntries(fields: readonly Entry[]): Entry[] {
  const used = new Set(fields.flatMap((e) => (typeof e === 'string' ? [] : [e.id])));
  return fields.map((entry, i) => {
    if (typeof entry !== 'string') return entry;
    const id = freshId(entry, used, i + 1);
    used.add(id);
    const type: FormFieldType = /message/i.test(entry) ? 'long' : /e-?mail/i.test(entry) ? 'email' : 'short';
    return { id, type, label: entry };
  });
}
