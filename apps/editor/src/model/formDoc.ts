/**
 * A form's entries as the editor stores them (SPEC 2.5, Forms): label strings from older documents, fields and
 * sections. Reading only checks the shape, so a half-made field survives a reload; the solver's validator says
 * what is still wrong. Turning entries into a layout block normalises every text and leaves out empty extras.
 */
import { normalizeText } from './normalize';

type Record_ = Record<string, unknown>;

const isRecord = (value: unknown): value is Record_ => typeof value === 'object' && value !== null && !Array.isArray(value);
const isStrings = (value: unknown) => Array.isArray(value) && value.every((v) => typeof v === 'string');
const optional = (value: unknown, test: (v: unknown) => boolean) => value === undefined || test(value);

function isRule(value: unknown): boolean {
  if (!isRecord(value) || typeof value.field !== 'string' || typeof value.op !== 'string') return false;
  return optional(value.value, (v) => typeof v === 'string' || typeof v === 'number' || isStrings(v));
}

function isCondition(value: unknown): boolean {
  return isRecord(value) && optional(value.match, (m) => m === 'all' || m === 'any') && Array.isArray(value.rules) && value.rules.every(isRule);
}

function isEntry(value: unknown): boolean {
  if (typeof value === 'string') return true;
  if (!isRecord(value) || typeof value.id !== 'string' || !optional(value.when, isCondition)) return false;
  if ('section' in value) return typeof value.section === 'string';
  return typeof value.type === 'string' && typeof value.label === 'string'
    && optional(value.help, (v) => typeof v === 'string') && optional(value.placeholder, (v) => typeof v === 'string')
    && optional(value.required, (v) => typeof v === 'boolean') && optional(value.options, isStrings);
}

/** True when a stored value can be a form's entries. */
export const isDocFormEntries = (value: unknown): boolean => Array.isArray(value) && value.every(isEntry);

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);

/** Every text a visitor reads in the entries, in order (rule values repeat options and are not counted). */
export function formTexts(entries: readonly unknown[]): string[] {
  return entries.flatMap((entry) => {
    if (typeof entry === 'string') return [entry];
    if (!isRecord(entry)) return [];
    if (typeof entry.section === 'string') return [entry.section];
    return [entry.label, entry.help, entry.placeholder, ...strings(entry.options)].filter((t): t is string => typeof t === 'string');
  });
}

function normalValue(value: unknown): unknown {
  if (typeof value === 'string') return normalizeText(value);
  return Array.isArray(value) ? value.map(normalValue) : value;
}

function normalCondition(when: unknown): unknown {
  if (!isRecord(when) || !Array.isArray(when.rules)) return when;
  return { ...when, rules: when.rules.map((rule) => (isRecord(rule) && 'value' in rule ? { ...rule, value: normalValue(rule.value) } : rule)) };
}

function normalEntry(entry: Record_): Record_ {
  const out: Record_ = {};
  for (const [key, value] of Object.entries(entry)) {
    if (key === 'when') out.when = normalCondition(value);
    else if (key === 'options') {
      const options = strings(value).map(normalizeText).filter((o) => o !== '');
      if (options.length > 0) out.options = options;
    } else if (key === 'label' || key === 'section') out[key] = normalizeText(String(value));
    else if (key === 'help' || key === 'placeholder') {
      const text = normalizeText(String(value));
      if (text !== '') out[key] = text;
    } else out[key] = value;
  }
  return out;
}

/** The entries of a layout form block: texts normalised, empty label strings dropped and empty extras left out. */
export function formCandidateEntries(entries: readonly unknown[]): unknown[] {
  return entries
    .map((entry) => (typeof entry === 'string' ? normalizeText(entry) : isRecord(entry) ? normalEntry(entry) : entry))
    .filter((entry) => entry !== '');
}
