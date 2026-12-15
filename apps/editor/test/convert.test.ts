/** "Turn into…" (docs/editor/turn-into.md): content carried across kinds, what is lost, and one undo step. */
import { describe, expect, it } from 'vitest';
import { addKindOf, contentOf, convertBlock } from '../src/model/convert';
import { blockOfKind } from '../src/model/convertBuild';
import { sentences } from '../src/model/convertPick';
import type { DocBlock, EditorDoc } from '../src/model/doc';
import { replaceBlock } from '../src/model/edits';
import { emptyHistory, record, undo } from '../src/model/history';
import type { AddKind } from '../src/model/labels';
import { blockStatus } from '../src/model/page';
import { placeholderImage, sampleDoc, websiteDoc } from '../src/model/samples';
import { everyKindDoc, PALETTE_KINDS } from '../src/model/testPages';

const KINDS: readonly AddKind[] = PALETTE_KINDS;
const SOURCES: DocBlock[] = [
  ...websiteDoc('w').blocks, ...sampleDoc('s').blocks, ...KINDS.map((kind) => blockOfKind(`n-${kind}`, kind)),
  ...everyKindDoc('e').blocks.map((block) => ({ ...block, id: `e-${block.id}` })),
];

/** All the text a block holds, as one string. */
function allText(block: DocBlock): string {
  const c = contentOf(block);
  return [c.title, c.body, c.note, ...c.lines].filter((t) => t !== undefined).join(' | ');
}

/** The sentences a block says, each of which a lossless conversion must keep somewhere. */
function said(block: DocBlock): string[] {
  const c = contentOf(block);
  return [c.title, c.note, ...c.lines, ...sentences(c.body ?? '')].filter((t): t is string => t !== undefined);
}

describe('convertBlock', () => {
  it('turns every sample block into every kind: same id, the new kind, and a block that lays out', () => {
    for (const source of SOURCES) {
      for (const target of KINDS) {
        const { block } = convertBlock(source, target);
        expect(block.id).toBe(source.id);
        expect(addKindOf(block)).toBe(target);
        const status = blockStatus(block);
        expect(status.ok || status.empty, `${source.id} -> ${target}: ${status.ok ? '' : status.message}`).toBe(true);
      }
    }
  });

  it('loses nothing it does not report', () => {
    for (const source of SOURCES) {
      for (const target of KINDS) {
        const { block, losses } = convertBlock(source, target);
        if (losses.length > 0) continue;
        const text = allText(block);
        for (const piece of said(source)) expect(text, `${source.id} -> ${target}`).toContain(piece.replace(/[.!?]$/, ''));
      }
    }
  });

  it('Writing: text becomes a bulleted list, one sentence per item, and back', () => {
    const text: DocBlock = { id: 't', kind: 'text', text: 'Fresh every day. Baked at four. Delivered by eight.' };
    const list = convertBlock(text, 'bulleted');
    expect(list).toEqual({ block: { id: 't', kind: 'list', style: 'bulleted', items: ['Fresh every day.', 'Baked at four.', 'Delivered by eight.'] }, losses: [] });
    expect(convertBlock(list.block, 'text')).toEqual({ block: text, losses: [] });
    expect(convertBlock(list.block, 'numbered').block).toEqual({ ...list.block, style: 'numbered' });
  });

  it('Writing: a heading changes level and a quote keeps who said it as a card title', () => {
    expect(convertBlock({ id: 'h', kind: 'heading', level: 1, text: 'Hello' }, 'h3').block).toEqual({ id: 'h', kind: 'heading', level: 3, text: 'Hello' });
    const quote: DocBlock = { id: 'q', kind: 'quote', text: 'Lovely bread.', cite: 'Ann' };
    const card = convertBlock(quote, 'card');
    expect(card).toEqual({ block: { id: 'q', kind: 'card', title: 'Ann', text: 'Lovely bread.' }, losses: [] });
    expect(convertBlock(card.block, 'quote').block).toEqual({ id: 'q', kind: 'quote', text: 'Lovely bread.', cite: 'Ann' });
  });

  it('Pictures: an image description becomes text and back; a chart keeps its bar labels', () => {
    const image: DocBlock = { id: 'i', kind: 'image', src: 'data:image/png;base64,AAAA', aspect: [4, 3], alt: 'Our shop front' };
    expect(convertBlock(image, 'text')).toEqual({ block: { id: 'i', kind: 'text', text: 'Our shop front.' }, losses: ['Picture will be removed'] });
    expect(convertBlock({ id: 't', kind: 'text', text: 'Our shop front' }, 'image')).toEqual({
      block: { id: 't', kind: 'image', src: placeholderImage('t'), aspect: [16, 9], alt: 'Our shop front' }, losses: [],
    });
    const chart = blockOfKind('c', 'chart');
    const list = convertBlock(chart, 'bulleted');
    expect(list.losses).toEqual(['Bar values will be removed', '"Visitors this week" will be removed']);
    expect(list.block).toMatchObject({ items: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] });
    expect(convertBlock(list.block, 'chart').block).toMatchObject({ title: 'Visitors this week', bars: [{ label: 'Mon' }, { label: 'Tue' }, { label: 'Wed' }, { label: 'Thu' }, { label: 'Fri' }, { label: 'Sat' }, { label: 'Sun' }] });
  });

  it('Website: a card and a question swap title and text; a form keeps its fields as a list', () => {
    const card: DocBlock = { id: 'c', kind: 'card', title: 'Sourdough', text: 'Slow rising.' };
    const qa = convertBlock(card, 'qa');
    expect(qa).toEqual({ block: { id: 'c', kind: 'qa', question: 'Sourdough', answer: 'Slow rising.' }, losses: [] });
    expect(convertBlock(qa.block, 'card').block).toEqual(card);
    const form: DocBlock = { id: 'f', kind: 'form', title: 'Order', fields: ['Name', 'Email'], submit: 'Send' };
    const list = convertBlock(form, 'numbered');
    expect(list).toEqual({
      block: { id: 'f', kind: 'list', style: 'numbered', items: ['Name', 'Email'] },
      losses: ['The "Send" button will be removed', '"Order" will be removed'],
    });
    expect(convertBlock(list.block, 'form').block).toEqual({ id: 'f', kind: 'form', title: 'Get in touch', fields: ['Name', 'Email'], submit: 'Send' });
  });

  it('says what is lost: extra entries, text without a place, entries too long for a label', () => {
    const list: DocBlock = { id: 'l', kind: 'list', style: 'bulleted', items: ['One', 'Two', 'Three', 'Four', 'Five'] };
    expect(convertBlock(list, 'buttons')).toEqual({ block: { id: 'l', kind: 'buttons', labels: ['One', 'Two', 'Three'] }, losses: ['Only the first 3 lines are kept'] });
    const card: DocBlock = { id: 'c', kind: 'card', title: 'Sourdough', text: 'Three days of slow rising for a crust that crackles.' };
    expect(convertBlock(card, 'h2')).toEqual({ block: { id: 'c', kind: 'heading', level: 2, text: 'Sourdough' }, losses: ['"Three days of slow risi…" will be removed'] });
    const long: DocBlock = { id: 'm', kind: 'list', style: 'bulleted', items: ['Short', 'A rather long entry for a menu link'] };
    expect(convertBlock(long, 'menu').losses).toEqual(['Only 1 of 2 lines are kept (the others are too long)']);
    expect(convertBlock({ id: 'd', kind: 'text', text: 'Hi' }, 'divider').losses).toEqual(['"Hi" will be removed']);
  });

  it('keeps width limits and layout preferences where the new kind has them', () => {
    const text: DocBlock = { id: 't', kind: 'text', text: 'Hello there', minWidth: 200, maxWidth: 800, beside: true, span: 4 };
    expect(convertBlock(text, 'image').block).toEqual({ id: 't', kind: 'image', src: placeholderImage('t'), aspect: [16, 9], alt: 'Hello there', minWidth: 200, maxWidth: 800, beside: true, span: 4 });
    expect(convertBlock(text, 'card')).toEqual({ block: { id: 't', kind: 'card', title: 'Title', text: 'Hello there', beside: true, span: 4 }, losses: ['Width limits will be removed'] });
    expect(convertBlock(text, 'h1')).toEqual({ block: { id: 't', kind: 'heading', level: 1, text: 'Hello there' }, losses: ['Width limits will be removed', 'Layout preferences will be removed'] });
  });

  it('gives a block with nothing to carry over the new kind\'s defaults', () => {
    expect(convertBlock({ id: 'd', kind: 'divider' }, 'card')).toEqual({ block: blockOfKind('d', 'card'), losses: [] });
    expect(convertBlock({ id: 't', kind: 'text', text: '  ' }, 'quote').block).toEqual(blockOfKind('t', 'quote'));
    expect(convertBlock({ id: 'i', kind: 'image', src: '', aspect: [16, 9] }, 'text').block).toEqual({ id: 'i', kind: 'text', text: '' });
  });

  it('is one undo step that restores the exact block, even right after typing into it', () => {
    const card: DocBlock = { id: 'c', kind: 'card', title: 'Sourdough', text: 'Slow rising.', beside: true, span: 5 };
    const before: EditorDoc = { id: 'p', title: 't', heuristic: { kind: 'golden' }, blocks: [card] };
    const typed = replaceBlock(before, { ...card, title: 'Sourdough bread' });
    let history = record(emptyHistory<EditorDoc>(), before, 'block:c', 0);
    const converted = replaceBlock(typed, convertBlock(typed.blocks[0] ?? card, 'image').block);
    history = record(history, typed, undefined, 10);
    expect(converted.blocks[0]?.kind).toBe('image');
    const back = undo(history, converted);
    expect(back?.value).toBe(typed);
    expect(back?.value.blocks[0]).toEqual({ ...card, title: 'Sourdough bread' });
    expect(back && undo(back.history, back.value)?.value).toBe(before);
  });

  it('changes nothing when the block already is the kind', () => {
    const card = blockOfKind('c', 'card');
    expect(convertBlock(card, 'card').block).toBe(card);
  });
});
