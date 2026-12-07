/** Turning what the user typed into a valid layout page, and the document edits. */
import { describe, expect, it } from 'vitest';
import type { DocBlock, EditorDoc } from '../src/model/doc';
import { insertBlocks, moveBlock } from '../src/model/edits';
import { aspectOf, aspectProblem, cropRange, defaultCropTolerance } from '../src/model/images';
import { normalizeText, unsupportedCharacters } from '../src/model/normalize';
import { derivePage } from '../src/model/page';

const doc = (blocks: DocBlock[]): EditorDoc => ({ id: 'p', title: 't', heuristic: { kind: 'golden' }, blocks });

describe('normalizeText', () => {
  it('turns typographic punctuation and runs of whitespace into the page word form', () => {
    expect(normalizeText('  \u201CHi\u201D \u2014 it\u2019s\n\n fine\u2026 ')).toBe('"Hi" - it\'s fine...');
    expect(normalizeText('a\u00A0b\tc')).toBe('a b c');
  });

  it('reports characters the bundled font cannot draw', () => {
    expect(unsupportedCharacters('caf\u00E9 \u4E2D \u{1F600} \u4E2D')).toEqual(['\u4E2D', '\u{1F600}']);
  });
});

describe('derivePage', () => {
  it('lays out valid blocks with normalised text and reports the rest by id', () => {
    const { page, problems } = derivePage(doc([
      { id: 'a', kind: 'text', text: 'Hello\n  world' },
      { id: 'b', kind: 'text', text: '   ' },
      { id: 'c', kind: 'heading', level: 2, text: 'x'.repeat(201) },
      { id: 'd', kind: 'text', text: 'snow \u2603' },
      { id: 'e', kind: 'image', src: '', aspect: [1, 1] },
      { id: 'f', kind: 'text', text: 'ok', minWidth: 300 },
    ]));
    expect(page.blocks).toEqual([{ id: 'a', kind: 'text', text: 'Hello world' }]);
    expect(problems.get('b')).toMatchObject({ empty: true });
    expect(problems.get('c')?.message).toMatch(/Too long/);
    expect(problems.get('d')?.message).toMatch(/U\+2603/);
    expect(problems.get('e')).toMatchObject({ empty: true });
    expect(problems.get('f')?.message).toMatch(/Minimum width/);
  });

  it('drops keys left undefined by the editor, which the page schema would reject', () => {
    const { page, problems } = derivePage(doc([{ id: 'i', kind: 'image', src: 'x.png', aspect: [3, 4], alt: undefined, cropTolerance: 34 }]));
    expect(problems.size).toBe(0);
    expect(Object.keys(page.blocks[0] ?? {})).not.toContain('alt');
  });

  it('rejects a portrait image whose crop tolerance cannot reach a square', () => {
    const { problems } = derivePage(doc([{ id: 'i', kind: 'image', src: 'x.png', aspect: [3, 4], cropTolerance: 33 }]));
    expect(problems.get('i')?.message).toMatch(/crop/i);
  });
});

describe('images', () => {
  it('reduces pixel sizes to an aspect with terms within the limit', () => {
    expect(aspectOf(1920, 1080)).toEqual([16, 9]);
    const [an, ad] = aspectOf(40001, 20000);
    expect(Math.max(an, ad)).toBeLessThanOrEqual(10000);
    expect(an / ad).toBeCloseTo(2, 3);
  });

  it('allows 2:3 to 4:1 only', () => {
    expect(aspectProblem([2, 3])).toBeUndefined();
    expect(aspectProblem([4, 1])).toBeUndefined();
    expect(aspectProblem([1, 2])).toMatch(/taller/);
    expect(aspectProblem([9, 2])).toMatch(/wider/);
  });

  it('starts the crop slider where a portrait image can still be cropped to a square', () => {
    expect(cropRange([3, 4])).toEqual({ min: 34, max: 50 });
    expect(cropRange([2, 3])).toEqual({ min: 50, max: 50 });
    expect(cropRange([16, 9]).min).toBe(10);
    expect(defaultCropTolerance([16, 9])).toBeUndefined();
    expect(defaultCropTolerance([3, 4])).toBe(34);
    expect(derivePage(doc([{ id: 'i', kind: 'image', src: 'x', aspect: [3, 4], cropTolerance: 34 }])).problems.size).toBe(0);
  });
});

describe('edits', () => {
  const text = (id: string): DocBlock => ({ id, kind: 'text', text: id });

  it('refuses to grow a page past the block limit', () => {
    const full = doc(Array.from({ length: 1000 }, (_, i) => text(`b${i}`)));
    const outcome = insertBlocks(full, 0, [text('extra')]);
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.message).toMatch(/at most 1000 blocks/);
  });

  it('moves a block to its target index in both directions', () => {
    const d = doc(['a', 'b', 'c', 'd'].map(text));
    expect(moveBlock(d, 0, 2).blocks.map((b) => b.id)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveBlock(d, 3, 1).blocks.map((b) => b.id)).toEqual(['a', 'd', 'b', 'c']);
    expect(moveBlock(d, 0, 4)).toBe(d);
  });
});
