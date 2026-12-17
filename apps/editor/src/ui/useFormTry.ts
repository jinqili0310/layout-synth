/**
 * "Show all / Try answers" for forms on the canvas: showing all draws every field and section (with a badge on
 * each conditional one); trying answers draws the page as a visitor would see it after answering so far.
 */
import type { LayoutPage } from '@layout-synth/layout';
import { useCallback, useMemo, useState } from 'react';
import type { Answers } from '../model/formLogic';
import { pageInState, type PageAnswers } from '../model/formPage';

export interface FormTry {
  trying: boolean;
  setTrying(trying: boolean): void;
  answersOf(blockId: string): Answers;
  answer(blockId: string, fieldId: string, value: string | readonly string[]): void;
}

export function useFormTry(drawn: LayoutPage): { page: LayoutPage; form: FormTry } {
  const [trying, setTryingState] = useState(false);
  const [answers, setAnswers] = useState<PageAnswers>({});
  const page = useMemo(() => (trying ? pageInState(drawn, answers) : drawn), [trying, drawn, answers]);
  const setTrying = useCallback((on: boolean) => {
    setTryingState(on);
    if (!on) setAnswers({});
  }, []);
  const answer = useCallback((blockId: string, fieldId: string, value: string | readonly string[]) => {
    setAnswers((all) => ({ ...all, [blockId]: { ...all[blockId], [fieldId]: value } }));
  }, []);
  const form = useMemo<FormTry>(() => ({ trying, setTrying, answersOf: (id) => answers[id] ?? {}, answer }), [trying, setTrying, answers, answer]);
  return { page, form };
}
