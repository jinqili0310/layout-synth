/**
 * The visitor's answers on a page with forms that have conditions (SPEC 2.5, Forms): the page drawn is the one in the
 * answers' state, each form keeping only what they show, laid out again by the solver when the set of shown entries
 * changes. Each state is solved once.
 */
import { solve, type Block, type Layout, type LayoutPage } from '@layout-synth/layout';
import type { Answers } from '../model/formLogic';
import { pageInState, stateKey, type PageAnswers } from '../model/formPage';
import type { ExportedPage } from './types';

export interface DrawnPage {
  /** The page as the solver laid it out for this state, for a check of the layout (window.lpDrawn). */
  page: LayoutPage;
  layout: Layout;
  /** The state's name (formPage.ts stateKey); empty when no form has conditions. */
  key: string;
}

function layoutPage(data: ExportedPage): LayoutPage {
  const { heuristic, variant, density, spacing, fonts, blocks } = data;
  return { format: 'layout-page/1', heuristic, ...(variant ? { variant } : {}), ...(density ? { density } : {}), ...(spacing ? { spacing } : {}), ...(fonts ? { fonts } : {}), blocks };
}

export class PageForms {
  private answers: PageAnswers = {};
  private readonly layouts = new Map<string, Layout>();

  constructor(private readonly data: ExportedPage) {}

  answersOf(block: string): Answers {
    return this.answers[block] ?? {};
  }

  /** Records an answer; true when it changes which entries are shown, so the page must be laid out again. */
  answer(block: string, field: string, value: string | readonly string[]): boolean {
    const page = layoutPage(this.data);
    const before = stateKey(page, this.answers);
    this.answers = { ...this.answers, [block]: { ...this.answers[block], [field]: value } };
    return stateKey(page, this.answers) !== before;
  }

  drawn(): DrawnPage {
    const full = layoutPage(this.data);
    const key = stateKey(full, this.answers);
    if (key === '') return { page: full, layout: this.data.layout, key };
    const page = pageInState(full, this.answers);
    const layout = this.layouts.get(key) ?? solve(page);
    this.layouts.set(key, layout);
    return { page, layout, key };
  }
}

/** The blocks of a drawn page by id. */
export const blockMap = (blocks: readonly Block[]): Map<string, Block> => new Map(blocks.map((b) => [b.id, b]));
