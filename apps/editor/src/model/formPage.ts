/** A page in one state of its forms (SPEC 2.5, Forms): each form with conditions drawn with only what its answers show. */
import type { FormBlock, LayoutPage } from '@layout-synth/layout';
import { hasConditions, projectForm, shownEntries, type Answers } from './formLogic';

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
