/**
 * A drawn form made to work (SPEC 2.5, Forms; docs/editor/forms.md): each control mark becomes an input of its
 * field's type, in place, holding the visitor's answer; Send checks the shown required questions and sends only
 * the shown answers. The marks stay where render.ts put them, as direct children of the box, joined to an empty
 * form through the form attribute, so nothing moves and nothing changes height.
 */
import type { Block } from '@layout-synth/layout';
import { isField, type Answers, type Field } from '../model/formLogic';
import { missingRequired, submission } from '../model/formPage';
import { swap } from './swap';

export interface FormActions {
  answers(block: string): Answers;
  answer(block: string, field: string, value: string | readonly string[]): void;
  /** A form passed its checks: what it sends, the shown answers only. */
  send(block: string, sent: Record<string, string | readonly string[]>): void;
}

type FormBlock = Block & { kind: 'form' };
interface Ctx { node: HTMLElement; block: FormBlock; form: HTMLFormElement; actions: FormActions; fields: Map<string, Field> }

const INPUT_TYPES: Partial<Record<Field['type'], string>> = { email: 'email', phone: 'tel', number: 'number', date: 'date' };
const controlId = (c: Ctx, field: string, option?: string) => `lp-${c.block.id}-${field}${option === undefined ? '' : `-${option.replace(/\W+/g, '_')}`}`;

function join(c: Ctx, node: HTMLElement, field: Field, option?: string): void {
  node.id = controlId(c, field.id, option);
  node.dataset.field = field.id;
  if (option !== undefined) node.dataset.option = option;
  node.setAttribute('form', c.form.id);
}

function textControl(c: Ctx, span: Element, field: Field): void {
  const tag = field.type === 'long' ? 'textarea' : field.type === 'dropdown' ? 'select' : 'input';
  const node = swap(span, tag);
  join(c, node, field);
  node.setAttribute('aria-label', field.label);
  if (field.required === true) node.setAttribute('aria-required', 'true');
  const answer = c.actions.answers(c.block.id)[field.id];
  const value = typeof answer === 'string' ? answer : '';
  if (node instanceof HTMLSelectElement) {
    node.append(new Option(field.placeholder ?? 'Choose…', ''), ...(field.options ?? []).map((o) => new Option(o, o)));
  } else if (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement) {
    if (node instanceof HTMLInputElement) node.type = INPUT_TYPES[field.type] ?? 'text';
    if (field.placeholder) node.placeholder = field.placeholder;
  }
  if (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement || node instanceof HTMLSelectElement) {
    node.name = field.id;
    node.value = value;
    node.addEventListener(tag === 'select' ? 'change' : 'input', () => answerField(c, field, node.value));
  }
}

function pick(c: Ctx, span: Element, field: Field, option: string): void {
  const node = swap(span, 'input');
  if (!(node instanceof HTMLInputElement)) return;
  const many = field.type === 'checkboxes';
  node.type = many ? 'checkbox' : 'radio';
  join(c, node, field, option);
  node.name = field.id;
  node.value = option;
  node.setAttribute('aria-label', `${field.label}: ${option}`);
  const answer = c.actions.answers(c.block.id)[field.id];
  node.checked = many ? Array.isArray(answer) && answer.includes(option) : answer === option;
  node.addEventListener('change', () => {
    if (!many) return answerField(c, field, option);
    const boxes = c.node.querySelectorAll<HTMLInputElement>(`input[data-field="${CSS.escape(field.id)}"]`);
    answerField(c, field, [...boxes].filter((b) => b.checked).map((b) => b.value));
  });
}

function chip(c: Ctx, span: Element, field: Field, option: string): void {
  const node = swap(span, 'button');
  if (!(node instanceof HTMLButtonElement)) return;
  node.type = 'button';
  join(c, node, field, option);
  node.setAttribute('role', 'radio');
  node.setAttribute('aria-label', `${field.label}: ${option}`);
  const on = c.actions.answers(c.block.id)[field.id] === option;
  node.setAttribute('aria-checked', String(on));
  node.classList.toggle('lc-on', on);
  node.addEventListener('click', () => {
    c.node.querySelectorAll<HTMLElement>(`button[data-field="${CSS.escape(field.id)}"]`).forEach((b) => {
      b.setAttribute('aria-checked', String(b === node));
      b.classList.toggle('lc-on', b === node);
    });
    answerField(c, field, option);
  });
}

function answerField(c: Ctx, field: Field, value: string | readonly string[]): void {
  markInvalid(c, field.id, false);
  c.actions.answer(c.block.id, field.id, value);
}

function markInvalid(c: Ctx, field: string, on: boolean): void {
  c.node.querySelectorAll<HTMLElement>(`[data-field="${CSS.escape(field)}"]:not(label)`).forEach((n) => {
    n.classList.toggle('lp-invalid', on);
    if (on) n.setAttribute('aria-invalid', 'true');
    else n.removeAttribute('aria-invalid');
    if (n instanceof HTMLInputElement || n instanceof HTMLTextAreaElement || n instanceof HTMLSelectElement) n.setCustomValidity(on ? 'Please answer this question.' : '');
  });
  const missing = new Set((c.node.dataset.missing ?? '').split(' ').filter(Boolean));
  if (on) missing.add(field);
  else missing.delete(field);
  if (missing.size > 0) c.node.dataset.missing = [...missing].join(' ');
  else delete c.node.dataset.missing;
}

function optionLabel(c: Ctx, span: Element, field: Field, option: string): void {
  const node = swap(span, 'label');
  if (node instanceof HTMLLabelElement) node.htmlFor = controlId(c, field.id, option);
  node.dataset.field = field.id;
}

function liveMark(c: Ctx, span: HTMLElement): void {
  const field = c.fields.get(span.dataset.field ?? '');
  if (!field) return;
  const option = span.dataset.option;
  if (span.classList.contains('lc-field')) textControl(c, span, field);
  else if (option !== undefined && span.classList.contains('lc-choice')) chip(c, span, field, option);
  else if (option !== undefined && (span.classList.contains('lc-dot') || span.classList.contains('lc-tick'))) pick(c, span, field, option);
  else if (option !== undefined && span.classList.contains('lc-option')) optionLabel(c, span, field, option);
}

/** Label strings (forms from before fields had types): a text field each, named by its label. */
function legacyFields(c: Ctx): void {
  const labels = c.block.fields.filter((e): e is string => typeof e === 'string');
  [...c.node.querySelectorAll('.lc-field:not([data-field])')].forEach((span, i) => {
    const input = swap(span, 'input');
    const label = labels[i] ?? `Field ${i + 1}`;
    if (!(input instanceof HTMLInputElement)) return;
    input.name = label;
    input.setAttribute('aria-label', label);
    input.setAttribute('form', c.form.id);
    if (/e-?mail/i.test(label)) input.type = 'email';
  });
}

function check(c: Ctx): boolean {
  const missing = missingRequired(c.block, c.actions.answers(c.block.id));
  for (const id of missing) markInvalid(c, id, true);
  const first = missing[0] === undefined ? undefined : c.node.querySelector<HTMLElement>(`[data-field="${CSS.escape(missing[0])}"]:not(label)`);
  first?.focus();
  if (first instanceof HTMLInputElement || first instanceof HTMLTextAreaElement || first instanceof HTMLSelectElement) first.reportValidity();
  return missing.length === 0;
}

export function liveForm(node: HTMLElement, block: FormBlock, actions: FormActions): void {
  const form = document.createElement('form');
  form.id = `lp-form-${block.id}`;
  form.className = 'lp-form';
  form.noValidate = true;
  form.setAttribute('aria-label', block.title);
  node.appendChild(form);
  const fields = new Map(block.fields.flatMap((e): [string, Field][] => (isField(e) ? [[e.id, e]] : [])));
  const c: Ctx = { node, block, form, actions, fields };
  legacyFields(c);
  node.querySelectorAll<HTMLElement>('[data-field]').forEach((span) => liveMark(c, span));
  node.querySelectorAll('button[type=submit]').forEach((b) => b.setAttribute('form', form.id));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (check(c)) actions.send(block.id, submission(block, actions.answers(block.id)));
  });
}
