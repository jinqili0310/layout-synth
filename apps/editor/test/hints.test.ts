/** Layout hints, section colours and "First steps" as the editor keeps them (SPEC 2.6). */
import { solveAt, type LayoutPage } from '@layout-synth/layout';
import { describe, expect, it } from 'vitest';
import type { DocBlock, EditorDoc } from '../src/model/doc';
import { setComposition } from '../src/model/edits';
import { FIRST_STEPS_KEY, readFirstSteps, tick, writeFirstSteps } from '../src/model/firstSteps';
import { anotherSectionVariant, anotherVariant, cleanHints, placeBeside, setBeside, setSectionVariant, setSpan, setVariant, spanFromWidth } from '../src/model/hints';
import { derivePage } from '../src/model/page';
import { blockTones, sectionBands, sectionKeys, sectionOf, setSectionTone } from '../src/model/sections';
import { readDoc, type KeyValueStorage } from '../src/model/storage';
import { withBleed } from '../src/ui/ImageDecor';

const LONG = 'The quick brown fox jumps over the lazy dog while the band plays on and the crowd cheers loudly.';
const doc = (blocks: DocBlock[], extra: Partial<EditorDoc> = {}): EditorDoc => ({ id: 'p', title: 't', heuristic: { kind: 'golden' }, blocks, ...extra });
const page: DocBlock[] = [
  { id: 'h', kind: 'heading', level: 2, text: 'Prices' },
  { id: 'a', kind: 'text', text: LONG },
  { id: 'b', kind: 'text', text: LONG },
  { id: 'n', kind: 'number', value: '120', label: 'What the number means' },
  { id: 'c', kind: 'card', title: 'Title', text: 'One sentence about this.' },
];

function memory(): KeyValueStorage {
  const items = new Map<string, string>();
  return { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => void items.set(k, v), removeItem: (k) => void items.delete(k) };
}

function rows(p: LayoutPage, w: number): string {
  return solveAt(p, w).rows.map((r) => `${r.lane}:${r.boxes.map((b) => `${b.block}/${b.span}`).join(',')}`).join(' | ');
}

describe('hints', () => {
  it('places a block beside another as one edit, with the snapped split on both', () => {
    const d = doc(page);
    const n = page[3] as DocBlock;
    const right = placeBeside(d, n, { id: 'a', side: 'right', first: 8, second: 4 });
    expect(right.blocks.map((b) => b.id)).toEqual(['h', 'a', 'n', 'b', 'c']);
    expect(right.blocks[1]).toMatchObject({ id: 'a', span: 8 });
    expect(right.blocks[1]).not.toHaveProperty('beside');
    expect(right.blocks[2]).toMatchObject({ id: 'n', span: 4, beside: true });
    const left = placeBeside(d, n, { id: 'b', side: 'left', first: 5, second: 7 });
    expect(left.blocks.map((b) => b.id)).toEqual(['h', 'a', 'n', 'b', 'c']);
    expect(left.blocks[2]).toMatchObject({ id: 'n', span: 5 });
    expect(left.blocks[3]).toMatchObject({ id: 'b', span: 7, beside: true });
    const added: DocBlock = { id: 'new', kind: 'text', text: 'x' };
    expect(placeBeside(d, added, { id: 'c', side: 'right', first: 6, second: 6 }).blocks.map((b) => b.id)).toEqual(['h', 'a', 'b', 'n', 'c', 'new']);
    const onHeading = placeBeside(d, n, { id: 'h', side: 'right', first: 6, second: 6 });
    expect(onHeading.blocks.map((b) => b.id)).toEqual(['h', 'n', 'a', 'b', 'c']);
    expect(onHeading.blocks[1]).toEqual(n);
    expect(placeBeside(d, n, { id: 'n', side: 'right', first: 6, second: 6 })).toBe(d);
  });

  it('sets and clears beside and span, and never on headings', () => {
    const text: DocBlock = { id: 'a', kind: 'text', text: 'x' };
    expect(setBeside(text, true)).toEqual({ ...text, beside: true });
    expect(setBeside(setBeside(text, true), false)).toEqual(text);
    expect(setSpan(text, 15)).toEqual({ ...text, span: 12 });
    expect(setSpan(setSpan(text, 4), undefined)).toEqual(text);
    const heading: DocBlock = { id: 'h', kind: 'heading', level: 2, text: 'x' };
    expect(setBeside(heading, true)).toBe(heading);
    expect(spanFromWidth(300, 1200)).toBe(3);
    expect(spanFromWidth(10, 1200)).toBe(1);
    expect(spanFromWidth(5000, 1200)).toBe(12);
  });

  it('drops stored hints that are out of range', () => {
    const bad = { id: 'a', kind: 'text', text: 'x', beside: 'yes', span: 13 } as unknown as DocBlock;
    expect(cleanHints(bad)).toEqual({ id: 'a', kind: 'text', text: 'x' });
    const good: DocBlock = { id: 'a', kind: 'text', text: 'x', beside: true, span: 4 };
    expect(cleanHints(good)).toBe(good);
  });

  it('passes the variant and hints to the solver, also for stand-ins', () => {
    const derived = derivePage(doc([...page, { id: 'e', kind: 'text', text: '', beside: true, span: 3 }], { variant: 2 }));
    expect(derived.page.variant).toBe(2);
    expect(derived.drawn.variant).toBe(2);
    expect(derived.drawn.blocks.find((b) => b.id === 'e')).toMatchObject({ beside: true, span: 3 });
    expect(derivePage(doc(page)).page.variant).toBeUndefined();
  });

  it('"Try another layout" picks the next variant that changes the layout, deterministically', () => {
    // Default lanes pin lone blocks, so the page needs blocks that can still pair up in more than one way.
    const richer: DocBlock[] = [...page, { id: 'i', kind: 'image', src: 'i.jpg', aspect: [3, 2] }, { id: 't', kind: 'text', text: LONG }];
    const base = derivePage(doc(richer)).page;
    const first = anotherVariant(base, 1440);
    expect(first).toBe(anotherVariant(base, 1440));
    expect(rows({ ...base, variant: first }, 1440)).not.toBe(rows(base, 1440));
    const second = anotherVariant({ ...base, variant: first }, 1440);
    expect(rows({ ...base, variant: second }, 1440)).not.toBe(rows({ ...base, variant: first }, 1440));
    expect(setVariant(doc(page, { variant: 2 }), 0).variant).toBeUndefined();
    expect(anotherVariant({ ...base, blocks: [] }, 1440)).toBe(1);
  });

  it('"Try another" for one section changes only the rows that section starts, and is stored per block', () => {
    const richer: DocBlock[] = [
      { id: 'top', kind: 'heading', level: 2, text: 'First' }, { id: 'x', kind: 'text', text: LONG }, { id: 'y', kind: 'text', text: LONG, beside: true },
      ...page, { id: 'i', kind: 'image', src: 'i.jpg', aspect: [3, 2] }, { id: 't', kind: 'text', text: LONG },
    ];
    const ids = new Set(['h', 'a', 'b', 'n', 'c', 'i', 't']);
    const base = derivePage(doc(richer)).page;
    const variant = anotherSectionVariant(base, ids, 1440);
    expect(variant).toBeDefined();
    expect(anotherSectionVariant(base, ids, 1440)).toBe(variant);
    const next = setSectionVariant(doc(richer), ids, variant ?? 0);
    expect(next.blocks.filter((b) => b.variant !== undefined).map((b) => b.id)).toEqual([...ids]);
    const before = rows(base, 1440).split(' | ');
    const after = rows(derivePage(next).page, 1440).split(' | ');
    const firstSection = (r: string[]): string[] => r.filter((row) => /[:,](top|x|y)\//.test(row));
    expect(firstSection(after)).toEqual(firstSection(before));
    expect(after).not.toEqual(before);
    expect(setSectionVariant(next, ids, 0).blocks).toEqual(doc(richer).blocks);
    expect(readDoc(JSON.parse(JSON.stringify(next)))?.blocks).toEqual(next.blocks);
  });

  it('a beside hint from "+" changes the layout on a wide page only', () => {
    const plain = derivePage(doc(page)).page;
    const beside = derivePage(doc(page.map((b) => (b.id === 'b' ? setBeside(b, true) : b)))).page;
    expect(rows(beside, 1440)).not.toBe(rows(plain, 1440));
    expect(rows(beside, 400)).toBe(rows(plain, 400));
  });
});

describe('sections', () => {
  const blocks: DocBlock[] = [{ id: 'x', kind: 'text', text: 'intro' }, ...page];

  it('starts a section at each heading', () => {
    const keys = sectionKeys(blocks);
    expect(keys.get('x')).toBe('start');
    expect(keys.get('h')).toBe('h');
    expect(keys.get('c')).toBe('h');
    expect(sectionOf(blocks, 'n')).toBe('h');
    expect(sectionOf(blocks, undefined)).toBe('start');
  });

  it('sets a tone, and the page background removes it', () => {
    const dark = setSectionTone(doc(blocks), 'h', 'inverse');
    expect(dark.tones).toEqual({ h: 'inverse' });
    expect(blockTones(sectionKeys(blocks), dark.tones).get('c')).toBe('inverse');
    expect(blockTones(sectionKeys(blocks), dark.tones).has('x')).toBe(false);
    expect(setSectionTone(dark, 'h', 'background').tones).toBeUndefined();
  });

  it('draws a band from halfway to the section above to the page bottom', () => {
    const boxes = [{ id: 'x', y: 0, height: 40 }, { id: 'h', y: 60, height: 30 }, { id: 'a', y: 110, height: 90 }];
    const bands = sectionBands(boxes, sectionKeys(blocks), { h: 'soft' }, 40);
    expect(bands).toEqual([{ key: 'h', tone: 'soft', top: 50, height: 190 }]);
    expect(sectionBands(boxes, sectionKeys(blocks), { start: 'accent' }, 40)).toEqual([{ key: 'start', tone: 'accent', top: -40, height: 90 }]);
    expect(sectionBands(boxes, sectionKeys(blocks), undefined, 40)).toEqual([]);
  });

  it('reads variant and tones back from storage, dropping bad values', () => {
    const stored = JSON.parse(JSON.stringify(doc(page, { variant: 3, tones: { h: 'inverse' } }))) as unknown;
    expect(readDoc(stored)).toMatchObject({ variant: 3, tones: { h: 'inverse' } });
    expect(readDoc({ ...doc(page), tones: { h: 'dark', x: 'grey' } })?.tones).toEqual({ h: 'inverse', x: 'soft' });
    expect(readDoc({ ...doc(page), tones: { h: '#101010' } })?.tones).toEqual({ h: 'inverse' });
    const bad = readDoc({ ...doc(page), variant: 9, tones: { h: 'purple' } });
    expect(bad?.variant).toBeUndefined();
    expect(bad?.tones).toBeUndefined();
  });
});

describe('first steps', () => {
  it('ticks each step once and keeps the state in storage', () => {
    const storage = memory();
    expect(readFirstSteps(storage)).toEqual({ done: [], closed: false });
    const state = tick(tick(readFirstSteps(storage), 'add'), 'add');
    expect(state.done).toEqual(['add']);
    writeFirstSteps(storage, { ...tick(state, 'preview'), closed: true });
    expect(readFirstSteps(storage)).toEqual({ done: ['add', 'preview'], closed: true });
  });

  it('reads a corrupt or foreign value as a fresh checklist', () => {
    const storage = memory();
    storage.setItem(FIRST_STEPS_KEY, '{oops');
    expect(readFirstSteps(storage)).toEqual({ done: [], closed: false });
    storage.setItem(FIRST_STEPS_KEY, JSON.stringify({ done: ['add', 'fly', 'add'], closed: 'yes' }));
    expect(readFirstSteps(storage)).toEqual({ done: ['add'], closed: false });
  });
});

describe('composition (SPEC 2.8)', () => {
  const picture: DocBlock = { id: 'i', kind: 'image', src: 'x.png', aspect: [4, 3] };

  it('stores calm as absent and passes the others to the solver', () => {
    const daring = setComposition(doc(page), 'daring');
    expect(derivePage(daring).page.composition).toBe('daring');
    expect(setComposition(daring, 'calm')).toEqual(doc(page));
  });

  it('asks a bleeding picture for the full width, and gives that width back when bleed is turned off', () => {
    const on = withBleed(picture as Extract<DocBlock, { kind: 'image' }>, 'on');
    expect(on).toMatchObject({ bleed: true, span: 12 });
    expect(withBleed(on, 'off')).toEqual({ ...picture, bleed: false });
    expect(withBleed({ ...on, bleed: false, span: 12 }, 'page')).toEqual({ ...picture, span: 12 });
  });
});
