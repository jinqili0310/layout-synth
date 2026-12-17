/**
 * The verifier's own reading of a form's conditions (SPEC 2.5, Forms): which entries a set of answers shows.
 * Entries are decided in order; a field that is not shown counts as empty in every later rule.
 */
import type { FormBlock, FormCondition, FormEntry, FormRule, FormSection } from '../types';

/** A visitor's answers by field id: a string, or the checked options of a checkboxes field. */
export type Answers = Readonly<Record<string, string | readonly string[]>>;
type Answer = string | readonly string[] | undefined;

const fold = (text: string) => text.trim().toLowerCase();

function isEmpty(answer: Answer): boolean {
  if (answer === undefined) return true;
  return typeof answer === 'string' ? answer.trim() === '' : answer.length === 0;
}

function numberOf(answer: Answer): number {
  if (typeof answer !== 'string' || answer.trim() === '') return Number.NaN;
  return Number(answer.trim());
}

function equals(answer: Answer, value: FormRule['value']): boolean {
  if (typeof value === 'number') return numberOf(answer) === value;
  return typeof answer === 'string' && typeof value === 'string' && fold(answer) === fold(value);
}

function anyOf(answer: Answer, value: FormRule['value']): boolean {
  const wanted = (Array.isArray(value) ? value : []).map(fold);
  if (answer === undefined) return false;
  const given = typeof answer === 'string' ? [answer] : answer;
  return given.some((a) => wanted.includes(fold(a)));
}

function contains(answer: Answer, value: FormRule['value']): boolean {
  if (typeof value !== 'string' || answer === undefined) return false;
  if (typeof answer === 'string') return fold(answer).includes(fold(value));
  return answer.some((a) => fold(a) === fold(value));
}

export function ruleHolds(rule: FormRule, answer: Answer): boolean {
  const limit = typeof rule.value === 'number' ? rule.value : Number.NaN;
  switch (rule.op) {
    case 'answered': return !isEmpty(answer);
    case 'empty': return isEmpty(answer);
    case 'is': return equals(answer, rule.value);
    case 'is-not': return !equals(answer, rule.value);
    case 'any-of': return anyOf(answer, rule.value);
    case 'contains': return contains(answer, rule.value);
    case 'more-than': return numberOf(answer) > limit;
    case 'less-than': return numberOf(answer) < limit;
  }
}

export function conditionHolds(when: FormCondition | undefined, answerOf: (id: string) => Answer): boolean {
  if (!when) return true;
  const results = when.rules.map((rule) => ruleHolds(rule, answerOf(rule.field)));
  return when.match === 'any' ? results.some(Boolean) : results.every(Boolean);
}

export const isSectionEntry = (entry: FormEntry): entry is FormSection => typeof entry !== 'string' && 'section' in entry;

/** Asked for each section and field object in order: does its own condition hold? `shownSoFar` holds shown field ids. */
export type OwnCondition = (entry: Exclude<FormEntry, string>, index: number, shownSoFar: ReadonlySet<string>) => boolean;

/** Which entries show (SPEC 2.5, Forms): a field needs its section on and its own condition; a section needs a shown field. */
export function visibility(block: FormBlock, on: OwnCondition): boolean[] {
  const shown: boolean[] = [];
  const shownIds = new Set<string>();
  let sectionOn = true;
  let section = -1;
  for (const [i, entry] of block.fields.entries()) {
    if (isSectionEntry(entry)) {
      sectionOn = on(entry, i, shownIds);
      section = i;
      shown.push(false);
      continue;
    }
    const visible = sectionOn && (typeof entry === 'string' || on(entry, i, shownIds));
    shown.push(visible);
    if (visible && typeof entry !== 'string') shownIds.add(entry.id);
    if (visible && section >= 0) shown[section] = true;
  }
  return shown;
}

/** Whether each entry of the form shows for these answers. */
export function shownEntries(block: FormBlock, answers: Answers): boolean[] {
  return visibility(block, (entry, _i, shownSoFar) => conditionHolds(entry.when, (id) => (shownSoFar.has(id) ? answers[id] : undefined)));
}
