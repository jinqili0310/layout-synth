/** A page in one state of its forms (SPEC 2.5, Forms): each form with conditions drawn with only what its answers show. */
import type { FormBlock, LayoutPage } from '@layout-synth/layout';
import { hasConditions, isField, projectForm, shownEntries, type Answers, type Form } from './formLogic';
import { isEmptyAnswer } from './formOps';

export type PageAnswers = Readonly<Record<string, Answers>>;

/** The form as its answers show it, or the form itself when it has no conditions. */
export function formInState(block: FormBlock, answers: Answers): FormBlock {
  return hasConditions(block) ? projectForm(block, shownEntries(block, answers)) : block;
}

/** The page with every form that has conditions in the state its answers give (no answers: nothing chosen yet). */
export function pageInState(page: LayoutPage, answers: PageAnswers): LayoutPage {
  if (!page.blocks.some((b) => b.kind === 'form' && hasConditions(b))) return page;
  return { ...page, blocks: page.blocks.map((b) => (b.kind === 'form' ? formInState(b, answers[b.id] ?? {}) : b)) };
}

/** What a visitor sends: the answers to the shown questions that have one; a hidden question is never sent. */
export function submission(form: Form, answers: Answers): Record<string, string | readonly string[]> {
  const shown = shownEntries(form, answers);
  const sent: Record<string, string | readonly string[]> = {};
  form.fields.forEach((entry, i) => {
    const answer = isField(entry) && shown[i] ? answers[entry.id] : undefined;
    if (isField(entry) && !isEmptyAnswer(answer) && answer !== undefined) sent[entry.id] = answer;
  });
  return sent;
}

/** The shown required questions still without an answer, in order. */
export function missingRequired(form: Form, answers: Answers): string[] {
  const shown = shownEntries(form, answers);
  return form.fields.flatMap((entry, i) => (isField(entry) && entry.required === true && shown[i] && isEmptyAnswer(answers[entry.id]) ? [entry.id] : []));
}

/** The page's visibility state as text: equal for any two sets of answers that show the same entries of every form. */
export function stateKey(page: LayoutPage, answers: PageAnswers): string {
  return page.blocks.filter((b): b is FormBlock => b.kind === 'form' && hasConditions(b))
    .map((b) => `${b.id}:${shownEntries(b, answers[b.id] ?? {}).map((on) => (on ? 1 : 0)).join('')}`).join(';');
}
