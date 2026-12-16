/** The ops a show-when rule may use (SPEC 2.5, Forms): what each one means, its words, and the field types it fits. */
import type { FormFieldType } from '@layout-synth/layout';

export type Op = 'is' | 'is-not' | 'any-of' | 'contains' | 'answered' | 'empty' | 'more-than' | 'less-than';
type Answer = string | readonly string[] | undefined;
type Value = string | number | readonly string[] | undefined;

const fold = (text: string) => text.trim().toLowerCase();

export function isEmptyAnswer(answer: Answer): boolean {
  if (answer === undefined) return true;
  return typeof answer === 'string' ? answer.trim() === '' : answer.length === 0;
}

function numberOf(answer: Answer): number {
  return typeof answer === 'string' && answer.trim() !== '' ? Number(answer.trim()) : Number.NaN;
}

function equals(answer: Answer, value: Value): boolean {
  if (typeof value === 'number') return numberOf(answer) === value;
  return typeof answer === 'string' && typeof value === 'string' && fold(answer) === fold(value);
}

function anyOf(answer: Answer, value: Value): boolean {
  const wanted = (Array.isArray(value) ? value : []).map(fold);
  const given = answer === undefined ? [] : typeof answer === 'string' ? [answer] : answer;
  return given.some((a) => wanted.includes(fold(a)));
}

function contains(answer: Answer, value: Value): boolean {
  if (typeof value !== 'string' || answer === undefined) return false;
  if (typeof answer === 'string') return fold(answer).includes(fold(value));
  return answer.some((a) => fold(a) === fold(value));
}

const limit = (value: Value) => (typeof value === 'number' ? value : Number.NaN);

interface OpRule { words: string; holds: (answer: Answer, value: Value) => boolean }

export const formOps: Readonly<Record<Op, OpRule>> = {
  is: { words: 'is', holds: equals },
  'is-not': { words: 'is not', holds: (a, v) => !equals(a, v) },
  'any-of': { words: 'is any of', holds: anyOf },
  contains: { words: 'contains', holds: contains },
  answered: { words: 'is answered', holds: (a) => !isEmptyAnswer(a) },
  empty: { words: 'is empty', holds: isEmptyAnswer },
  'more-than': { words: 'is more than', holds: (a, v) => numberOf(a) > limit(v) },
  'less-than': { words: 'is less than', holds: (a, v) => numberOf(a) < limit(v) },
};

/** The ops a rule on a field of this type may use, in the order the rule builder offers them. */
export function opsFor(type: FormFieldType): Op[] {
  if (type === 'number') return ['is', 'is-not', 'more-than', 'less-than', 'answered', 'empty'];
  if (type === 'checkboxes') return ['any-of', 'contains', 'answered', 'empty'];
  if (type === 'radio' || type === 'dropdown' || type === 'yesno') return ['is', 'is-not', 'any-of', 'answered', 'empty'];
  return ['is', 'is-not', 'contains', 'answered', 'empty'];
}

/** An op in plain words: "is any of". */
export const opWords = (op: Op): string => formOps[op].words;
