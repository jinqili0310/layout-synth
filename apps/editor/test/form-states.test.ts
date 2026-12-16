/** A page's forms in one state of their answers: on the canvas (Try answers), its badges, and the worker's check of every state. */
import type { LayoutPage } from '@layout-synth/layout';
import { describe, expect, it } from 'vitest';
import { compositeMarks } from '../src/model/compositeMarks';
import { formBadges } from '../src/model/formMarks';
import { missingRequired, pageInState, stateKey, submission } from '../src/model/formPage';
import { starterContactForm } from '../src/model/starterPages';
import { createSolverHost } from '../src/worker/handler';
import type { PageEditRequest } from '../src/worker/protocol';

const contact = starterContactForm();
const page: LayoutPage = { format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks: [{ id: 't', kind: 'text', text: 'Hello there.' }, contact] };
const ids = (p: LayoutPage) => {
  const block = p.blocks[1];
  return block?.kind === 'form' ? block.fields.map((e) => (typeof e === 'string' ? e : e.id)) : [];
};

describe('a page in one state of its forms', () => {
  it('draws only what the answers show, without conditions, and leaves other blocks alone', () => {
    expect(ids(pageInState(page, {}))).toEqual(['name', 'email', 'topic', 'note', 'message']);
    expect(ids(pageInState(page, { [contact.id]: { topic: 'Wholesale' } }))).toEqual(['name', 'email', 'topic', 'wholesale', 'company', 'volume', 'note', 'message']);
    const shown = pageInState(page, { [contact.id]: { topic: 'Order' } });
    expect(shown.blocks[0]).toBe(page.blocks[0]);
    expect(JSON.stringify(shown)).not.toContain('"when"');
  });

  it('is the page itself when no form has conditions', () => {
    const plain: LayoutPage = { ...page, blocks: [page.blocks[0] ?? contact] };
    expect(pageInState(plain, {})).toBe(plain);
  });
});

describe('canvas badges', () => {
  it('puts each conditional entry\'s condition, in words, on its first line', () => {
    const marks = compositeMarks(contact, 16, 24, 600, 900);
    const badges = formBadges(contact, marks);
    expect(badges.map((b) => [b.entry, b.text])).toEqual([['order', 'Shown when What\'s it about? is Order'], ['wholesale', 'Shown when What\'s it about? is Wholesale']]);
    const order = marks.find((m) => m.entry === 'order');
    expect(badges[0]?.top).toBe(order?.top);
  });
});

describe('the worker\'s check', () => {
  it('verifies every state of a page\'s forms, not only the one drawn', () => {
    const host = createSolverHost(() => 0);
    host.handle({ id: 1, type: 'load', page });
    const reply = host.handle({ id: 2, type: 'verify' });
    // Nothing or Other chosen, Order, Wholesale, and every entry shown (the editor's view).
    expect(reply.type === 'verified' && reply.states).toBe(4);
    expect(reply.type === 'verified' && reply.report.ok).toBe(true);
  });

  it('checks only the page as drawn when asked for that scope (previews: picker options, live drag)', () => {
    const host = createSolverHost(() => 0);
    host.handle({ id: 1, type: 'load', page });
    const reply = host.handle({ id: 2, type: 'verify', scope: 'drawn' });
    expect(reply.type === 'verified' && reply.states).toBe(1);
    expect(reply.type === 'verified' && reply.report.ok).toBe(true);
  });

  it('leaves the loaded page as it was, so the next edit gives the same rows as without the check', () => {
    const edit: PageEditRequest = { kind: 'splice', index: 0, deleteCount: 1, blocks: [{ id: 't', kind: 'text', text: 'Hello there, and welcome to the shop.' }] };
    const checked = createSolverHost(() => 0);
    checked.handle({ id: 1, type: 'load', page });
    checked.handle({ id: 2, type: 'verify' });
    const plain = createSolverHost(() => 0);
    plain.handle({ id: 1, type: 'load', page });
    expect(checked.handle({ id: 3, type: 'edit', edit })).toEqual(plain.handle({ id: 3, type: 'edit', edit }));
  });
});

describe('sending a form', () => {
  it('sends only the shown questions, and asks for the shown required ones left empty', () => {
    const answers = { name: 'Ada', topic: 'Wholesale', order: 'F-1', company: ' ', volume: '20' };
    expect(submission(contact, answers)).toEqual({ name: 'Ada', topic: 'Wholesale', volume: '20' });
    expect(missingRequired(contact, answers)).toEqual(['email', 'company']);
    expect(missingRequired(contact, { name: 'Ada', email: 'a@b.c', topic: 'Order' })).toEqual([]);
  });

  it('names the visibility state of a page, the same for answers that show the same entries', () => {
    expect(stateKey(page, { [contact.id]: { topic: 'Other' } })).toBe(stateKey(page, {}));
    expect(stateKey(page, { [contact.id]: { topic: 'Order' } })).not.toBe(stateKey(page, {}));
  });
});
