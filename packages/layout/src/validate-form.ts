/**
 * Input rules of a form's entries (SPEC 2.5, Forms): labels, fields and sections, and conditions that may only
 * name earlier fields, so they can never form a cycle. The solver checks their structure; it never evaluates them.
 */
import { LIMITS, pair } from './data';

type Record_ = Record<string, unknown>;
type Issue = [string, string];
type Check = (name: string, value: unknown) => Issue | undefined;
type Kind = 'text' | 'number' | 'choice' | 'checkboxes';

const F = LIMITS.composite.kinds.form;
const ID = new RegExp(F.idPattern);
const TEXT = ['short', 'long', 'email', 'phone', 'date'];
const CHOICE = ['radio', 'dropdown'];
const TYPES = new Set([...TEXT, 'number', ...CHOICE, 'checkboxes', 'yesno']);
const FIELD_KEYS = new Set(['id', 'type', 'label', 'help', 'placeholder', 'required', 'options', 'when']);
const SECTION_KEYS = new Set(['id', 'section', 'when']);
const OPS = new Set(['is', 'is-not', 'any-of', 'contains', 'answered', 'empty', 'more-than', 'less-than']);
const YES_NO = ['Yes', 'No'];

interface Known { kind: Kind; options: readonly string[] }

function isRecord(value: unknown): value is Record_ {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const fold = (s: string) => s.trim().toLowerCase();

function kindOf(type: string): Kind {
  if (type === 'number') return 'number';
  if (type === 'checkboxes') return 'checkboxes';
  return CHOICE.includes(type) || type === 'yesno' ? 'choice' : 'text';
}

function optionsIssue(field: Record_, name: string, label: Check): Issue | undefined {
  const type = String(field.type);
  const needs = CHOICE.includes(type) || type === 'checkboxes';
  if (!needs) return field.options === undefined ? undefined : ['form.options', `${name} is a ${type} field and cannot have options`];
  const [lo, hi] = pair(F.options, 'limits form.options');
  const options = field.options;
  if (!Array.isArray(options) || options.length < lo || options.length > hi) return ['form.options', `${name} needs ${lo} to ${hi} options`];
  for (const [i, option] of options.entries()) {
    const found = label(`${name} option ${i}`, option);
    if (found) return found;
  }
  const folded = new Set(options.map((o) => fold(String(o))));
  return folded.size === options.length ? undefined : ['form.options', `${name} has two equal options`];
}

function fieldIssue(field: Record_, name: string, label: Check, words: (chars: number) => Check): Issue | undefined {
  if (Object.keys(field).some((k) => !FIELD_KEYS.has(k)) || typeof field.type !== 'string' || !TYPES.has(field.type)) {
    return ['form.entry', `${name} must be a field with a known type and no unknown key`];
  }
  if (field.required !== undefined && typeof field.required !== 'boolean') return ['form.entry', `${name} required must be true or false`];
  return label(`${name} label`, field.label)
    ?? (field.help === undefined ? undefined : words(F.helpChars)(`${name} help`, field.help))
    ?? (field.placeholder === undefined ? undefined : label(`${name} placeholder`, field.placeholder))
    ?? optionsIssue(field, name, label);
}

function isValue(value: unknown, known: Known, label: Check): boolean {
  if (known.kind === 'number') return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= F.valueMax;
  if (typeof value !== 'string' || label('value', value)) return false;
  return known.kind === 'text' || known.options.some((o) => fold(o) === fold(value));
}

function valueIssue(op: string, value: unknown, known: Known, label: Check): string | undefined {
  const { kind } = known;
  if (op === 'answered' || op === 'empty') return value === undefined ? undefined : 'takes no value';
  if (op === 'more-than' || op === 'less-than') return kind === 'number' && isValue(value, known, label) ? undefined : 'needs a number field and a number';
  if (op === 'any-of') {
    const [lo, hi] = pair(F.anyOf, 'limits form.anyOf');
    const ok = kind !== 'text' && kind !== 'number' && Array.isArray(value) && value.length >= lo && value.length <= hi && value.every((v) => isValue(v, known, label));
    return ok ? undefined : `needs a choice field and ${lo} to ${hi} of its options`;
  }
  if (op === 'contains') return (kind === 'text' || kind === 'checkboxes') && isValue(value, known, label) ? undefined : 'needs a text or checkboxes field and a value';
  return kind !== 'checkboxes' && isValue(value, known, label) ? undefined : 'needs a value of the field\'s type';
}

function ruleIssue(rule: unknown, name: string, earlier: ReadonlyMap<string, Known>, label: Check): Issue | undefined {
  if (!isRecord(rule) || Object.keys(rule).some((k) => k !== 'field' && k !== 'op' && k !== 'value')) return ['form.rule', `${name} must be {field, op, value?}`];
  const known = typeof rule.field === 'string' ? earlier.get(rule.field) : undefined;
  if (!known) return ['form.rule', `${name} must name a field that comes before it`];
  if (typeof rule.op !== 'string' || !OPS.has(rule.op)) return ['form.rule', `${name} has an unknown op`];
  const problem = valueIssue(rule.op, rule.value, known, label);
  return problem ? ['form.rule', `${name}: ${rule.op} ${problem}`] : undefined;
}

function whenIssue(when: unknown, name: string, earlier: ReadonlyMap<string, Known>, label: Check): Issue | undefined {
  if (when === undefined) return undefined;
  const [lo, hi] = pair(F.rules, 'limits form.rules');
  if (!isRecord(when) || Object.keys(when).some((k) => k !== 'match' && k !== 'rules')) return ['form.rule', `${name} when must be {match?, rules}`];
  if (when.match !== undefined && when.match !== 'all' && when.match !== 'any') return ['form.rule', `${name} match must be "all" or "any"`];
  const rules = when.rules;
  if (!Array.isArray(rules) || rules.length < lo || rules.length > hi) return ['form.rule', `${name} needs ${lo} to ${hi} rules`];
  for (const [i, rule] of rules.entries()) {
    const found = ruleIssue(rule, `${name} rule ${i}`, earlier, label);
    if (found) return found;
  }
  return undefined;
}

function sectionIssue(entry: Record_, name: string, words: (chars: number) => Check): Issue | undefined {
  if (Object.keys(entry).some((k) => !SECTION_KEYS.has(k))) return ['form.entry', `${name} must be a section with no unknown key`];
  return words(F.sectionChars)(`${name} title`, entry.section);
}

/** Structure of each entry in order: ids, shapes, conditions naming earlier fields only, and non-empty sections. */
function entryIssue(entry: unknown, i: number, state: { ids: Set<string>; earlier: Map<string, Known> }, label: Check, words: (chars: number) => Check): Issue | undefined {
  const name = `field ${i}`;
  if (typeof entry === 'string') return label(name, entry);
  if (!isRecord(entry)) return ['form.entry', `${name} must be a label, a field or a section`];
  if (typeof entry.id !== 'string' || !ID.test(entry.id)) return ['form.id', `${name} id must match ${F.idPattern}`];
  if (state.ids.has(entry.id)) return ['form.id', `${name} id "${entry.id}" is used more than once`];
  state.ids.add(entry.id);
  const shape = 'section' in entry ? sectionIssue(entry, name, words) : fieldIssue(entry, name, label, words);
  if (shape) return shape;
  const found = whenIssue(entry.when, name, state.earlier, label);
  if (!found && !('section' in entry)) {
    const type = String(entry.type);
    const options = type === 'yesno' ? YES_NO : Array.isArray(entry.options) ? entry.options.map(String) : [];
    state.earlier.set(entry.id, { kind: kindOf(type), options });
  }
  return found;
}

const isSection = (entry: unknown) => isRecord(entry) && 'section' in entry;

function sectionsIssue(entries: readonly unknown[]): Issue | undefined {
  if (entries.every(isSection)) return ['form.section', 'a form needs at least one field'];
  const empty = entries.findIndex((entry, i) => isSection(entry) && (i === entries.length - 1 || isSection(entries[i + 1])));
  return empty < 0 ? undefined : ['form.section', `field ${empty} is a section with no fields`];
}

/** The first rule a form's `fields` break, given the composite label and words checks. */
export function formEntriesIssue(entries: readonly unknown[], label: Check, words: (chars: number) => Check): Issue | undefined {
  const state = { ids: new Set<string>(), earlier: new Map<string, Known>() };
  for (const [i, entry] of entries.entries()) {
    const found = entryIssue(entry, i, state, label, words);
    if (found) return found;
  }
  return sectionsIssue(entries);
}
