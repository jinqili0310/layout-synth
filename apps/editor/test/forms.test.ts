/** Forms with conditions in the editor (SPEC 2.5, Forms): its evaluator, projection, plain words and safe edits. */
import { validatePage, type FormBlock, type FormEntry } from '@layout-synth/layout';
import { describe, expect, it } from 'vitest';
import { compositeCandidate, isDocComposite } from '../src/model/compositeDoc';
import { compositeMarks } from '../src/model/compositeMarks';
import {
  addRule, conditionText, fieldsBefore, hasConditions, moveEntry, opsFor, projectForm, readEntries, removeEntry, shownEntries,
} from '../src/model/formLogic';
import { addField, addSection, changeField, withType } from '../src/model/formEdit';
import { starterContactForm } from '../src/model/starterPages';

const form = (fields: [FormEntry, ...FormEntry[]]): FormBlock => ({ id: 'f', kind: 'form', title: 'Get in touch', fields, submit: 'Send' });
const check = (block: object) => validatePage({ format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks: [block] });

const TOPIC = form([
  { id: 'name', type: 'short', label: 'Name', required: true },
  { id: 'topic', type: 'radio', label: 'Topic', options: ['Order', 'Wholesale', 'Other'] },
  { id: 'order', type: 'short', label: 'Order number', when: { rules: [{ field: 'topic', op: 'is', value: 'Order' }] } },
  { id: 'wholesale', section: 'Wholesale', when: { rules: [{ field: 'topic', op: 'is', value: 'Wholesale' }] } },
  { id: 'company', type: 'short', label: 'Company' },
  { id: 'volume', type: 'number', label: 'Kilos a month' },
  { id: 'call', type: 'yesno', label: 'Need a call?', when: { rules: [{ field: 'volume', op: 'more-than', value: 50 }] } },
  { id: 'rest', section: 'Anything else' },
  'Message',
]);

const ids = (block: FormBlock) => block.fields.map((e) => (typeof e === 'string' ? e : e.id));
const shown = (answers: Record<string, string | string[]>) => TOPIC.fields.flatMap((e, i) => (shownEntries(TOPIC, answers)[i] ? [typeof e === 'string' ? e : e.id] : []));

describe('the editor evaluator', () => {
  it('shows a section and its fields only while its rule holds, and follows chains', () => {
    expect(shown({})).toEqual(['name', 'topic', 'rest', 'Message']);
    expect(shown({ topic: 'Order' })).toEqual(['name', 'topic', 'order', 'rest', 'Message']);
    expect(shown({ topic: 'wholesale ', volume: '80' })).toEqual(['name', 'topic', 'wholesale', 'company', 'volume', 'call', 'rest', 'Message']);
    expect(shown({ topic: 'Order', volume: '80' })).not.toContain('call');
  });

  it('projects a state to a valid form without conditions', () => {
    const projected = projectForm(TOPIC, shownEntries(TOPIC, { topic: 'Order' }));
    expect(ids(projected)).toEqual(['name', 'topic', 'order', 'rest', 'Message']);
    expect(hasConditions(projected)).toBe(false);
    expect(check(projected)).toEqual([]);
    expect(hasConditions(TOPIC)).toBe(true);
  });
});

describe('plain words for conditions', () => {
  it('says when an entry shows', () => {
    const wholesale = TOPIC.fields[3];
    const call = TOPIC.fields[6];
    expect(typeof wholesale === 'object' ? conditionText(TOPIC, wholesale.when) : '').toBe('Shown when Topic is Wholesale');
    expect(typeof call === 'object' ? conditionText(TOPIC, call.when) : '').toBe('Shown when Kilos a month is more than 50');
    const any = { match: 'any' as const, rules: [{ field: 'topic', op: 'any-of' as const, value: ['Order', 'Other'] }, { field: 'name', op: 'empty' as const }] };
    expect(conditionText(TOPIC, any)).toBe('Shown when Topic is any of Order, Other or Name is empty');
  });

  it('offers only the ops a field type allows, and only earlier fields', () => {
    expect(opsFor('checkboxes')).toEqual(['any-of', 'contains', 'answered', 'empty']);
    expect(opsFor('number')).toEqual(['is', 'is-not', 'more-than', 'less-than', 'answered', 'empty']);
    expect(fieldsBefore(TOPIC, 6).map((f) => f.id)).toEqual(['name', 'topic', 'order', 'company', 'volume']);
  });
});

describe('editing a form safely', () => {
  it('refuses a move that puts a field before one its rule names', () => {
    expect(moveEntry(TOPIC, 2, -1)).toBeUndefined();
    expect(moveEntry(TOPIC, 1, 1)).toBeUndefined();
    expect(moveEntry(TOPIC, 7, 1)).toBeUndefined();
    const moved = moveEntry(TOPIC, 0, 1);
    expect(moved && ids(moved).slice(0, 2)).toEqual(['topic', 'name']);
  });

  it('removes the rules that named a removed field, and the condition with its last rule', () => {
    const without = removeEntry(TOPIC, 5);
    const call = without.fields.find((e) => typeof e === 'object' && e.id === 'call');
    expect(call && typeof call === 'object' && 'when' in call).toBe(false);
    expect(check(without)).toEqual([]);
    expect(ids(removeEntry(removeEntry(without, 4), 4))).toEqual(['name', 'topic', 'order', 'rest', 'Message']);
  });

  it('adds a rule on the nearest earlier choice field, with its first option', () => {
    const withRule = addRule(TOPIC, 8);
    expect(withRule.fields[8]).toBe('Message');
    const message = { ...TOPIC, fields: [...TOPIC.fields.slice(0, 8), { id: 'message', type: 'long' as const, label: 'Message' }] };
    const next = addRule(message, 8).fields[8];
    expect(typeof next === 'object' && next.when).toEqual({ rules: [{ field: 'call', op: 'is', value: 'Yes' }] });
  });
});

describe('legacy forms', () => {
  it('reads label strings as short text fields, and Message as long text', () => {
    expect(readEntries(['Name', 'Your email', 'Message'])).toEqual([
      { id: 'name', type: 'short', label: 'Name' },
      { id: 'your-email', type: 'email', label: 'Your email' },
      { id: 'message', type: 'long', label: 'Message' },
    ]);
    expect(readEntries(['Name', 'Name', '9 lives']).map((f) => typeof f === 'object' && f.id)).toEqual(['name', 'name-2', 'field-3']);
  });

  it('keeps a legacy form as it is, and stores a rich one', () => {
    const legacy = { id: 'c', kind: 'form' as const, title: 'T', fields: ['Name', 'Message'], submit: 'Send' };
    expect(compositeCandidate(legacy)).toEqual(legacy);
    expect(isDocComposite({ ...TOPIC })).toBe(true);
    expect(isDocComposite({ ...TOPIC, fields: [{ id: 'x', type: 'short' }] })).toBe(false);
    expect(compositeCandidate({ ...TOPIC, fields: [{ id: 'a', type: 'short', label: ' A ', help: ' ', options: [] }] })).toEqual({ ...TOPIC, fields: [{ id: 'a', type: 'short', label: 'A' }] });
  });
});

describe('the starter Contact form', () => {
  it('asks what it is about, and shows the order number or the wholesale section to match', () => {
    const block = starterContactForm();
    expect(check(block)).toEqual([]);
    expect(hasConditions(block)).toBe(true);
    const labels = (answers: Record<string, string>) => projectForm(block, shownEntries(block, answers)).fields.map((e) => (typeof e === 'string' ? e : 'label' in e ? e.label : e.section));
    expect(labels({})).not.toContain('Order number');
    expect(labels({ topic: 'Order' })).toContain('Order number');
    expect(labels({ topic: 'Wholesale' })).toEqual(expect.arrayContaining(['Wholesale', 'Company', 'Kilos a month']));
  });
});

describe('form marks', () => {
  it('draws labels with a required star, option lines with dots, and controls that name their field', () => {
    const dashed = form([{ id: 'how-many', type: 'radio', label: 'How many', required: true, options: ['One', 'Two'] }, { id: 'note-1', type: 'long', label: 'Note' }]);
    const marks = compositeMarks(dashed, 16, 24, 400, 600);
    const texts = marks.flatMap((m) => (m.text === undefined ? [] : [m.text]));
    expect(texts).toEqual(expect.arrayContaining(['How many *', 'One', 'Two', 'Note', 'Send']));
    expect(marks.filter((m) => m.cls === 'lc-dot').map((m) => [m.field, m.option])).toEqual([['how-many', 'One'], ['how-many', 'Two']]);
    expect(marks.find((m) => m.cls.includes('lc-field-long'))?.field).toBe('note-1');
  });
});

describe('form edits from the Block tab', () => {
  it('starts a rule on a field over when its new type cannot hold it', () => {
    const topic = TOPIC.fields[1];
    if (typeof topic !== 'object' || 'section' in topic) throw new Error('topic');
    const next = changeField(TOPIC, 1, withType(topic, 'number'));
    const order = next.fields[2];
    expect(typeof order === 'object' && order.when?.rules).toEqual([{ field: 'topic', op: 'is', value: 0 }]);
    expect(check(next)).toEqual([]);
  });

  it('adds fields and sections that keep the form valid, reading label strings as fields', () => {
    const legacy = form(['Name', 'Message']);
    expect(addField(legacy).fields.map((e) => typeof e === 'object' && e.id)).toEqual(['name', 'message', 'question']);
    const sectioned = addSection(legacy);
    expect(check(sectioned)).toEqual([]);
    expect(sectioned.fields.slice(2)).toEqual([{ id: 'more-details', section: 'More details' }, { id: 'details', type: 'short', label: 'Details' }]);
  });
});
