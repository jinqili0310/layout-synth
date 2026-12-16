/**
 * A page's visibility states (SPEC 2.5, Forms): the combinations of its forms' states, their projections, and the
 * check of the caller's layout for each. The caller lays out each projection, so the verifier never needs the solver.
 */
import { LIMITS } from '../data';
import type { Block, FormBlock, FormEntry, Layout, Page, Violation } from '../types';
import { verify, type VerifyOptions } from '../verify';
import { isSectionEntry } from './evaluate';
import { formStates, hasConditions } from './states';

/** Hidden entry indices by form block id; a form that is absent is in its all-shown state. */
export type PageState = ReadonlyMap<string, readonly number[]>;

export interface PageStates {
  states: PageState[];
  /** False when some form, or the combination of the page's forms, was past the bound. */
  exact: boolean;
}

const BOUND = LIMITS.composite.kinds.form.states;
const isForm = (block: Block): block is FormBlock => block.kind === 'form';

/** Every state the verifier checks for the page, the all-shown state last. */
export function pageStates(page: Page): PageStates {
  const forms = page.blocks.filter(isForm).filter(hasConditions);
  const each = forms.map((form) => ({ id: form.id, ...formStates(form) }));
  const exact = each.every((f) => f.exact);
  const count = each.reduce((n, f) => n * f.hidden.length, 1);
  if (count > BOUND) {
    const states = each.flatMap((f) => f.hidden.filter((h) => h.length > 0).map((h): PageState => new Map([[f.id, h]])));
    return { states: [...states, new Map()], exact: false };
  }
  let states: Map<string, readonly number[]>[] = [new Map()];
  for (const f of each) states = states.flatMap((state) => f.hidden.map((h) => new Map([...state, [f.id, h]])));
  return { states, exact };
}

function withoutWhen(entry: FormEntry): FormEntry {
  if (typeof entry === 'string') return entry;
  if (isSectionEntry(entry)) return { id: entry.id, section: entry.section };
  const { when: _when, ...rest } = entry;
  return rest;
}

function projectForm(block: FormBlock, hidden: readonly number[]): FormBlock {
  const kept = block.fields.filter((_, i) => !hidden.includes(i)).map(withoutWhen);
  const owns = (i: number) => {
    const next = kept[i + 1];
    return next !== undefined && !isSectionEntry(next);
  };
  const fields = kept.filter((e, i) => !isSectionEntry(e) || owns(i));
  return { ...block, fields };
}

/** The page a renderer draws for this state: each form keeps only its shown entries, and no entry keeps a `when`. */
export function projectPage(page: Page, state: PageState): Page {
  const blocks = page.blocks.map((block) => (isForm(block) ? projectForm(block, state.get(block.id) ?? []) : block));
  return { ...page, blocks };
}

export interface StateReport {
  state: PageState;
  violations: Violation[];
}

/** Verifies the caller's layout of each state's projection (SPEC 9); `layoutFor` is called once per state, in order. */
export function verifyFormStates(page: Page, layoutFor: (projected: Page) => Layout | object, options: VerifyOptions = {}): { states: StateReport[]; exact: boolean } {
  const { states, exact } = pageStates(page);
  const reports = states.map((state) => {
    const projected = projectPage(page, state);
    return { state, violations: verify(projected, layoutFor(projected), options).violations };
  });
  return { states: reports, exact };
}
