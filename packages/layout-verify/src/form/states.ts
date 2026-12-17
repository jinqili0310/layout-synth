/**
 * The visibility states the verifier checks for a form, and for a page (SPEC 2.5, Forms): the distinct shown sets
 * of every combination of candidate answers, or past the bound, all hidden, all shown and each condition alone.
 */
import { LIMITS } from '../data';
import type { FormBlock, FormField, FormRule } from '../types';
import { isSectionEntry, shownEntries, visibility, type Answers } from './evaluate';

type Candidate = string | readonly string[];

export interface FormStates {
  /** Each state's hidden entry indices, ascending; the all-shown state is `[]`. */
  hidden: number[][];
  /** False when the combinations exceeded the bound and the fallback states were taken instead. */
  exact: boolean;
}

const BOUND = LIMITS.composite.kinds.form.states;
const fold = (text: string) => text.trim().toLowerCase();

function distinctBy<T>(items: readonly T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => (seen.has(key(item)) ? false : (seen.add(key(item)), true)));
}

function subsets(options: readonly string[]): string[][] {
  let out: string[][] = [[]];
  for (const option of options) out = [...out, ...out.map((s) => [...s, option])];
  return out;
}

function numberCandidates(rules: readonly FormRule[]): string[] {
  const values = [...new Set(rules.flatMap((r) => (typeof r.value === 'number' ? [r.value] : [])))].sort((a, b) => a - b);
  const first = values[0];
  const last = values[values.length - 1];
  if (first === undefined || last === undefined) return ['', '0'];
  const between = values.slice(1).map((v, i) => ((values[i] ?? v) + v) / 2);
  return ['', ...values, ...between, first - 1, last + 1].map((v) => (typeof v === 'number' ? String(v) : v));
}

function textCandidates(rules: readonly FormRule[]): string[] {
  const values = rules.flatMap((r) => (typeof r.value === 'string' ? [r.value] : []));
  const contained = rules.flatMap((r) => (r.op === 'contains' && typeof r.value === 'string' ? [r.value] : []));
  const used = values.join('').toLowerCase();
  let fresh = '';
  for (let code = 0x21; code <= 0xff && fresh === ''; code++) {
    const char = String.fromCharCode(code);
    if (!used.includes(char.toLowerCase())) fresh = char;
  }
  const joined = contained.length > 0 ? [contained.join(' ')] : [];
  return distinctBy(['', ...values, ...joined, ...(fresh === '' ? [] : [fresh])], fold);
}

function checkboxCandidates(field: FormField, rules: readonly FormRule[]): Candidate[] {
  const options = field.options ?? [];
  const mentioned = new Set(rules.flatMap((r) => (Array.isArray(r.value) ? r.value : typeof r.value === 'string' ? [r.value] : [])).map(fold));
  const named = options.filter((o) => mentioned.has(fold(o)));
  const other = options.find((o) => !mentioned.has(fold(o)));
  return [...subsets(named), ...(other === undefined ? [] : [[other]])];
}

/** The candidate answers of a field, given the rules that name it. */
export function candidatesOf(field: FormField, rules: readonly FormRule[]): Candidate[] {
  switch (field.type) {
    case 'radio': case 'dropdown': return ['', ...(field.options ?? [])];
    case 'yesno': return ['', 'Yes', 'No'];
    case 'checkboxes': return checkboxCandidates(field, rules);
    case 'number': return numberCandidates(rules);
    default: return textCandidates(rules);
  }
}

const hiddenOf = (shown: readonly boolean[]) => shown.flatMap((s, i) => (s ? [] : [i]));

function referenced(block: FormBlock): { field: FormField; rules: FormRule[] }[] {
  const rules = block.fields.flatMap((e) => (typeof e === 'string' ? [] : e.when?.rules ?? []));
  return block.fields.flatMap((e) => {
    if (typeof e === 'string' || isSectionEntry(e)) return [];
    const own = rules.filter((r) => r.field === e.id);
    return own.length > 0 ? [{ field: e, rules: own }] : [];
  });
}

function fallback(block: FormBlock): number[][] {
  const conditional = block.fields.flatMap((e, i) => (typeof e !== 'string' && e.when ? [i] : []));
  const sectionOf = (index: number) => block.fields.slice(0, index + 1).findLastIndex((e) => isSectionEntry(e));
  const alone = (k: number) => visibility(block, (e, i) => !e.when || i === k || i === sectionOf(k));
  return [hiddenOf(visibility(block, (e) => !e.when)), [], ...conditional.map((k) => hiddenOf(alone(k)))];
}

/** The states the verifier checks for one form. */
export function formStates(block: FormBlock): FormStates {
  const fields = referenced(block);
  const lists = fields.map(({ field, rules }) => candidatesOf(field, rules));
  const count = lists.reduce((n, list) => n * list.length, 1);
  if (count > BOUND) return { hidden: distinctBy(fallback(block), String), exact: false };
  let combos: Answers[] = [{}];
  for (const [k, list] of lists.entries()) {
    const id = fields[k]?.field.id ?? '';
    combos = combos.flatMap((answers) => list.map((answer) => ({ ...answers, [id]: answer })));
  }
  const hidden = combos.map((answers) => hiddenOf(shownEntries(block, answers)));
  return { hidden: distinctBy([...hidden, []], String), exact: true };
}

export const hasConditions = (block: FormBlock) => block.fields.some((e) => typeof e !== 'string' && e.when !== undefined);
