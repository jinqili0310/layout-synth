/** Forms (SPEC 2.5, Forms): entries, their parts, and the input rules of conditions. */
import { verify } from '@layout-synth/layout-verify';
import { describe, expect, it } from 'vitest';
import { compositeParts, solve, validatePage, type Block, type FormBlock, type LayoutPage } from '../src/index';
import { HEURISTICS } from './random-page';

const page = (blocks: unknown[]): LayoutPage => ({ format: 'layout-page/1', heuristic: HEURISTICS[0], blocks } as LayoutPage);
const form = (fields: unknown[]): unknown => ({ id: 'f', kind: 'form', title: 'Get in touch', fields, submit: 'Send' });
const rulesOf = (fields: unknown[]) => validatePage(page([form(fields)])).map((issue) => issue.rule);
const shape = (block: FormBlock) => compositeParts(block).map((p) => (p.kind === 'space' ? `${p.role}:space(${p.lines})` : p.kind === 'lines' ? `${p.role}:lines` : `${p.role}:${p.kind}`));

export const TOPIC_FORM: FormBlock = {
  id: 'contact-form', kind: 'form', title: 'Send us a note', submit: 'Send',
  fields: [
    { id: 'name', type: 'short', label: 'Name', required: true },
    { id: 'email', type: 'email', label: 'Email', required: true },
    { id: 'topic', type: 'radio', label: "What's it about?", options: ['Order', 'Wholesale', 'Other'] },
    { id: 'order', type: 'short', label: 'Order number', when: { rules: [{ field: 'topic', op: 'is', value: 'Order' }] } },
    { id: 'wholesale', section: 'Wholesale', when: { rules: [{ field: 'topic', op: 'is', value: 'Wholesale' }] } },
    { id: 'company', type: 'short', label: 'Company', required: true },
    { id: 'volume', type: 'number', label: 'Kilos a month', help: 'A rough figure is fine.' },
    { id: 'big', type: 'yesno', label: 'Need a call?', when: { rules: [{ field: 'volume', op: 'more-than', value: 50 }] } },
    { id: 'none', section: 'Message' },
    { id: 'message', type: 'long', label: 'Message' },
  ],
};

describe('form parts (SPEC 2.5, Forms)', () => {
  it('keeps a form of labels as space(3) per field', () => {
    const legacy: FormBlock = { id: 'f', kind: 'form', title: 'Hi', fields: ['Name', 'Email'], submit: 'Send' };
    expect(shape(legacy)).toEqual(['title:lines', 'field-0:space(3)', 'field-1:space(3)', 'submit:chips']);
  });

  it('gives each field its label, help and control, and each section a band and a title', () => {
    expect(shape(TOPIC_FORM)).toEqual([
      'title:lines',
      'label-name:lines', 'control-name:space(2)',
      'label-email:lines', 'control-email:space(2)',
      'label-topic:lines', 'option-topic-0:lines', 'option-topic-1:lines', 'option-topic-2:lines',
      'label-order:lines', 'control-order:space(2)',
      'band-wholesale:space(1)', 'section-wholesale:lines',
      'label-company:lines', 'control-company:space(2)',
      'label-volume:lines', 'help-volume:lines', 'control-volume:space(2)',
      'label-big:lines', 'control-big:chips',
      'band-none:space(1)', 'section-none:lines',
      'label-message:lines', 'control-message:space(4)',
      'submit:chips',
    ]);
  });

  it('marks required labels with an asterisk', () => {
    const name = compositeParts(TOPIC_FORM).find((p) => p.role === 'label-name');
    expect(name?.kind === 'lines' && name.text.chars).toBe('Name *'.length);
  });

  it('lays out a conditional form as its all-shown state', () => {
    expect(validatePage(page([TOPIC_FORM]))).toEqual([]);
    const p = page([TOPIC_FORM as Block]);
    expect(verify(p, solve(p)).violations).toEqual([]);
  });
});

describe('form input rules (SPEC 2.5, Forms)', () => {
  const topic = { id: 'topic', type: 'radio', label: 'Topic', options: ['A', 'B'] };
  const when = (rule: unknown) => ({ id: 'x', type: 'short', label: 'X', when: { rules: [rule] } });

  it('accepts labels, fields and sections up to 16 entries', () => {
    expect(rulesOf(Array.from({ length: 16 }, (_, i) => `Field ${i}`))).toEqual([]);
    expect(rulesOf(Array.from({ length: 17 }, (_, i) => `Field ${i}`))).toEqual(['composite.count']);
  });

  it('rejects a bad id, a duplicate id, an unknown type and an unknown key', () => {
    expect(rulesOf([{ id: 'Bad', type: 'short', label: 'A' }])).toEqual(['form.id']);
    expect(rulesOf([{ id: 'a', type: 'short', label: 'A' }, { id: 'a', type: 'short', label: 'B' }])).toEqual(['form.id']);
    expect(rulesOf([{ id: 'a', type: 'colour', label: 'A' }])).toEqual(['form.entry']);
    expect(rulesOf([{ id: 'a', type: 'short', label: 'A', size: 3 }])).toEqual(['form.entry']);
  });

  it('needs options on choice fields only, distinct ignoring case', () => {
    expect(rulesOf([{ id: 'a', type: 'radio', label: 'A' }])).toEqual(['form.options']);
    expect(rulesOf([{ id: 'a', type: 'short', label: 'A', options: ['x', 'y'] }])).toEqual(['form.options']);
    expect(rulesOf([{ id: 'a', type: 'dropdown', label: 'A', options: ['x', 'X'] }])).toEqual(['form.options']);
  });

  it('needs at least one field, and a field in every section', () => {
    expect(rulesOf([{ id: 's', section: 'Only' }])).toEqual(['form.section']);
    expect(rulesOf(['Name', { id: 's', section: 'Empty' }])).toEqual(['form.section']);
    expect(rulesOf(['Name', { id: 's', section: 'Empty' }, { id: 't', section: 'Next' }, 'Other'])).toEqual(['form.section']);
  });

  it('rejects a rule that names a later field, itself, a section or no field (no cycles)', () => {
    expect(rulesOf([when({ field: 'topic', op: 'is', value: 'A' }), topic])).toEqual(['form.rule']);
    expect(rulesOf([topic, { ...when({ field: 'x', op: 'answered' }) }])).toEqual(['form.rule']);
    expect(rulesOf(['Name', { id: 's', section: 'S' }, when({ field: 's', op: 'answered' })])).toEqual(['form.rule']);
    expect(rulesOf([topic, when({ field: 'nope', op: 'answered' })])).toEqual(['form.rule']);
  });

  it('accepts chains: a rule may name a field that has a condition of its own', () => {
    const chained = { id: 'y', type: 'short', label: 'Y', when: { rules: [{ field: 'x', op: 'answered' }] } };
    expect(rulesOf([topic, when({ field: 'topic', op: 'is', value: 'A' }), chained])).toEqual([]);
  });

  it('checks each op and value against the named field type', () => {
    const num = { id: 'n', type: 'number', label: 'N' };
    const boxes = { id: 'c', type: 'checkboxes', label: 'C', options: ['P', 'Q'] };
    const ok = (fields: unknown[]) => expect(rulesOf(fields)).toEqual([]);
    const bad = (fields: unknown[]) => expect(rulesOf(fields)).toEqual(['form.rule']);
    ok([topic, when({ field: 'topic', op: 'any-of', value: ['A', 'B'] })]);
    bad([topic, when({ field: 'topic', op: 'is', value: 'C' })]);
    bad([topic, when({ field: 'topic', op: 'more-than', value: 3 })]);
    bad([topic, when({ field: 'topic', op: 'answered', value: 'A' })]);
    ok([num, when({ field: 'n', op: 'more-than', value: 2.5 })]);
    ok([num, when({ field: 'n', op: 'is', value: 4 })]);
    bad([num, when({ field: 'n', op: 'is', value: 'four' })]);
    bad([num, when({ field: 'n', op: 'less-than', value: 2e9 })]);
    ok([boxes, when({ field: 'c', op: 'contains', value: 'P' })]);
    bad([boxes, when({ field: 'c', op: 'is', value: 'P' })]);
    ok(['Name', { id: 'e', type: 'email', label: 'E' }, when({ field: 'e', op: 'contains', value: '@shop' })]);
    ok([{ id: 'y', type: 'yesno', label: 'Y' }, when({ field: 'y', op: 'is', value: 'Yes' })]);
    bad([{ id: 'y', type: 'yesno', label: 'Y' }, when({ field: 'y', op: 'is', value: 'Maybe' })]);
  });

  it('caps rules at 4 and checks match', () => {
    const rule = { field: 'topic', op: 'answered' };
    expect(rulesOf([topic, { id: 'x', type: 'short', label: 'X', when: { rules: [rule, rule, rule, rule, rule] } }])).toEqual(['form.rule']);
    expect(rulesOf([topic, { id: 'x', type: 'short', label: 'X', when: { match: 'some', rules: [rule] } }])).toEqual(['form.rule']);
  });
});
