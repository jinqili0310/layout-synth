/** Forms with conditions (SPEC 2.5, Forms) in the verifier: input rules, its own evaluator, the states it enumerates. */
import { describe, expect, it } from 'vitest';
import { verify } from '../src/verify';
import { formStates, pageStates, projectPage, shownEntries, verifyFormStates, type Answers } from '../src/form';
import type { Block, FormBlock, Page } from '../src/types';
import { constructAlone } from './construct';

const page = (blocks: Block[]): Page => ({ format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks });
const form = (fields: FormBlock['fields']): FormBlock => ({ id: 'f', kind: 'form', title: 'Get in touch', fields, submit: 'Send' });
const codesOf = (fields: unknown[]) => verify(page([form(fields as FormBlock['fields'])]), { format: 'layout/2', frames: [], rows: [] }).violations.map((v) => v.code);

const TOPIC: FormBlock = form([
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

const shown = (block: FormBlock, answers: Answers) => block.fields.map((_, i) => i).filter((i) => shownEntries(block, answers)[i]);

describe('form input rules in the verifier', () => {
  it('reports forward and self references, sections named by rules, and op/value mismatches as input.limit', () => {
    const topic = { id: 'topic', type: 'radio', label: 'Topic', options: ['A', 'B'] };
    const when = (rule: unknown) => ({ id: 'x', type: 'short', label: 'X', when: { rules: [rule] } });
    expect(codesOf([when({ field: 'topic', op: 'is', value: 'A' }), topic])).toEqual(['input.limit']);
    expect(codesOf([topic, when({ field: 'x', op: 'answered' })])).toEqual(['input.limit']);
    expect(codesOf(['Name', { id: 's', section: 'S' }, when({ field: 's', op: 'answered' })])).toEqual(['input.limit']);
    expect(codesOf([topic, when({ field: 'topic', op: 'is', value: 'C' })])).toEqual(['input.limit']);
    expect(codesOf([topic, when({ field: 'topic', op: 'less-than', value: 3 })])).toEqual(['input.limit']);
    expect(codesOf([{ id: 'a', type: 'radio', label: 'A' }])).toEqual(['input.limit']);
    expect(codesOf(['Name', { id: 's', section: 'Empty' }])).toEqual(['input.limit']);
    expect(codesOf([{ id: 'a', type: 'short', label: 'A' }, { id: 'a', type: 'short', label: 'B' }])).toEqual(['input.limit']);
  });

  it('reports an unknown type or op as input.schema', () => {
    expect(codesOf([{ id: 'a', type: 'colour', label: 'A' }])).toEqual(['input.schema']);
  });
});

describe('the verifier evaluator', () => {
  it('shows an entry when its rules hold, and hides a section with its fields', () => {
    expect(shown(TOPIC, {})).toEqual([0, 1, 7, 8]);
    expect(shown(TOPIC, { topic: 'order' })).toEqual([0, 1, 2, 7, 8]);
    expect(shown(TOPIC, { topic: 'Wholesale' })).toEqual([0, 1, 3, 4, 5, 7, 8]);
  });

  it('follows chains: a hidden field counts as empty in later rules', () => {
    expect(shown(TOPIC, { topic: 'Wholesale', volume: '80' })).toEqual([0, 1, 3, 4, 5, 6, 7, 8]);
    expect(shown(TOPIC, { topic: 'Order', volume: '80' })).toEqual([0, 1, 2, 7, 8]);
    expect(shown(TOPIC, { topic: 'Wholesale', volume: 'lots' })).toEqual([0, 1, 3, 4, 5, 7, 8]);
  });

  it('evaluates every op, and match any', () => {
    const boxes = { id: 'c', type: 'checkboxes' as const, label: 'C', options: ['P', 'Q', 'R'] };
    const text = { id: 't', type: 'short' as const, label: 'T' };
    const at = (rule: object, answers: Answers, match?: 'all' | 'any') => {
      const f = form([boxes, text, { id: 'x', type: 'short', label: 'X', when: { ...(match ? { match } : {}), rules: [rule as never] } }]);
      return shownEntries(f, answers)[2];
    };
    expect(at({ field: 'c', op: 'contains', value: 'Q' }, { c: ['Q'] })).toBe(true);
    expect(at({ field: 'c', op: 'any-of', value: ['P', 'R'] }, { c: ['Q'] })).toBe(false);
    expect(at({ field: 'c', op: 'empty' }, { c: [] })).toBe(true);
    expect(at({ field: 't', op: 'contains', value: 'SHOP' }, { t: 'my shop ltd' })).toBe(true);
    expect(at({ field: 't', op: 'is-not', value: 'a' }, { t: ' A ' })).toBe(false);
    expect(at({ field: 't', op: 'answered' }, { t: '   ' })).toBe(false);
    const f = form([text, { id: 'x', type: 'short', label: 'X', when: { match: 'any', rules: [{ field: 't', op: 'is', value: 'a' }, { field: 't', op: 'is', value: 'b' }] } }]);
    expect(shownEntries(f, { t: 'b' })[1]).toBe(true);
  });
});

describe('the states the verifier checks', () => {
  it('enumerates the distinct shown sets of the candidate answers, plus all shown', () => {
    const states = formStates(TOPIC);
    expect(states.exact).toBe(true);
    expect(states.hidden.map((h) => h.join(','))).toEqual(['2,3,4,5,6', '3,4,5,6', '2,6', '2', '']);
  });

  it('projects a state: only the shown entries, and no conditions', () => {
    const projected = projectPage(page([TOPIC]), new Map([['f', [2, 3, 4, 5, 6]]]));
    const block = projected.blocks[0] as FormBlock;
    expect(block.fields.map((e) => (typeof e === 'string' ? e : e.id))).toEqual(['name', 'topic', 'rest', 'Message']);
    expect(block.fields.some((e) => typeof e !== 'string' && 'when' in e)).toBe(false);
    expect(page([TOPIC]).blocks[0]).toBe(TOPIC);
  });

  it('falls back past the bound to all hidden, all shown and each condition alone', () => {
    const many: FormBlock['fields'] = [];
    for (let i = 0; i < 4; i++) many.push({ id: `n${i}`, type: 'number', label: `N${i}` });
    for (let i = 0; i < 4; i++) {
      const rules = [0, 1, 2, 3].map((k) => ({ field: `n${k}`, op: 'more-than' as const, value: 10 * i + k }));
      many.push({ id: `x${i}`, type: 'short', label: `X${i}`, when: { rules } });
    }
    const states = formStates(form(many));
    expect(states.exact).toBe(false);
    expect(states.hidden.map((h) => h.join(','))).toEqual(['4,5,6,7', '', '5,6,7', '4,6,7', '4,5,7', '4,5,6']);
  });

  it('combines the states of the forms of a page', () => {
    const other = { ...TOPIC, id: 'g' };
    expect(pageStates(page([TOPIC, other])).states.length).toBe(25);
    expect(pageStates(page([{ id: 't', kind: 'text', text: 'Hi' }])).states).toEqual([new Map()]);
  });

  it('verifies every state with the layout the caller gives for its projection', () => {
    const p = page([TOPIC]);
    const seen: number[] = [];
    const good = verifyFormStates(p, (projected) => {
      seen.push((projected.blocks[0] as FormBlock).fields.length);
      return constructAlone(projected);
    });
    expect(seen).toEqual([4, 5, 7, 8, 9]);
    expect(good.states.every((s) => s.violations.length === 0)).toBe(true);
    const allShown = constructAlone(p);
    const bad = verifyFormStates(p, () => allShown);
    expect(bad.states.filter((s) => s.violations.length > 0).length).toBe(4);
  });
});
