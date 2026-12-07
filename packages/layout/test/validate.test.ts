import { describe, expect, it } from 'vitest';
import { LayoutError, requireValidPage, validatePage, type Block, type LayoutPage } from '../src/index';

function page(blocks: unknown[]): unknown {
  return { format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks };
}

function rulesOf(input: unknown): string[] {
  return validatePage(input).map((issue) => `${issue.block ?? '-'}:${issue.rule}`);
}

const TEXT: Block = { id: 't', kind: 'text', text: 'Hello world' };
const IMAGE: Block = { id: 'i', kind: 'image', src: 'a.jpg', aspect: [4, 3] };

describe('validatePage (SPEC 2.4)', () => {
  it('accepts a page at the limits', () => {
    const valid: LayoutPage = {
      format: 'layout-page/1',
      heuristic: { kind: 'modular', ratio: 'perfect-fifth' },
      blocks: [
        { id: 'h', kind: 'heading', level: 3, text: 'Title' },
        { ...TEXT, minWidth: 224, maxWidth: 720 },
        { id: 'p', kind: 'image', src: 'p.jpg', aspect: [3, 4], cropTolerance: 34 },
        { id: 'w', kind: 'image', src: 'w.jpg', aspect: [4, 1], cropTolerance: 10 },
      ],
    };
    expect(validatePage(valid)).toEqual([]);
    expect(requireValidPage(valid)).toBe(valid);
  });

  it('rejects a wrong format, heuristic or blocks field', () => {
    expect(rulesOf({ format: 'x', heuristic: { kind: 'golden' }, blocks: [] })).toEqual(['-:page.format']);
    expect(rulesOf({ format: 'layout-page/1', heuristic: { kind: 'modular', ratio: 'octave' }, blocks: [] })).toEqual(['-:page.heuristic']);
    expect(rulesOf({ format: 'layout-page/1', heuristic: { kind: 'golden' } })).toEqual(['-:page.blocks']);
    expect(rulesOf(null)).toEqual(['-:page.shape']);
  });

  it('rejects more than 1000 blocks', () => {
    const blocks = Array.from({ length: 1001 }, (_, i) => ({ ...TEXT, id: `b${i}` }));
    expect(rulesOf(page(blocks))).toEqual(['-:page.blocks']);
  });

  it('rejects bad and duplicate ids', () => {
    expect(rulesOf(page([{ ...TEXT, id: 'a b' }]))).toEqual(['a b:block.id']);
    expect(rulesOf(page([TEXT, TEXT]))).toEqual(['t:block.id-unique']);
  });

  it('rejects text that is not single-space separated supported words', () => {
    expect(rulesOf(page([{ ...TEXT, text: 'two  spaces' }]))).toEqual(['t:text.words']);
    expect(rulesOf(page([{ ...TEXT, text: ' lead' }]))).toEqual(['t:text.words']);
    expect(rulesOf(page([{ ...TEXT, text: 'soft\u00adhyphen' }]))).toEqual(['t:text.words']);
    expect(rulesOf(page([{ ...TEXT, text: 'tab\there' }]))).toEqual(['t:text.words']);
  });

  it('rejects text and headings over their length and word-width limits', () => {
    expect(rulesOf(page([{ ...TEXT, text: 'a '.repeat(2500) + 'a' }]))).toEqual(['t:text.length']);
    expect(rulesOf(page([{ id: 'h', kind: 'heading', level: 1, text: 'a'.repeat(201) }]))).toEqual(['h:text.length']);
    // "M" is 1850 units wide (font-metrics.json, unitsPerEm 2048): 15 fit 14 em = 28672 units, 16 do not.
    expect(rulesOf(page([{ ...TEXT, text: 'M'.repeat(15) }]))).toEqual([]);
    expect(rulesOf(page([{ ...TEXT, text: 'M'.repeat(16) }]))).toEqual(['t:text.word-width']);
    // 7.5 em = 15360 units: 8 "M" (14800) fit, 9 (16650) do not.
    expect(rulesOf(page([{ id: 'h', kind: 'heading', level: 2, text: 'M'.repeat(8) }]))).toEqual([]);
    expect(rulesOf(page([{ id: 'h', kind: 'heading', level: 2, text: 'M'.repeat(9) }]))).toEqual(['h:text.word-width']);
  });

  it('rejects heading levels outside 1 to 3', () => {
    expect(rulesOf(page([{ id: 'h', kind: 'heading', level: 4, text: 'x' }]))).toEqual(['h:heading.level']);
  });

  it('rejects image aspects, tolerances and portrait shapes the cap cannot hold', () => {
    expect(rulesOf(page([{ ...IMAGE, aspect: [0, 3] }]))).toEqual(['i:image.aspect']);
    expect(rulesOf(page([{ ...IMAGE, aspect: [5, 1] }]))).toEqual(['i:image.aspect-range']);
    expect(rulesOf(page([{ ...IMAGE, aspect: [1, 2] }]))).toEqual(['i:image.aspect-range']);
    expect(rulesOf(page([{ ...IMAGE, cropTolerance: 9 }]))).toEqual(['i:image.crop-tolerance']);
    expect(rulesOf(page([{ ...IMAGE, aspect: [3, 4], cropTolerance: 33 }]))).toEqual(['i:image.square-crop']);
    expect(rulesOf(page([{ ...IMAGE, src: '' }]))).toEqual(['i:block.shape']);
  });

  it('rejects width bounds outside the limits', () => {
    expect(rulesOf(page([{ ...TEXT, minWidth: 225 }]))).toEqual(['t:block.min-width']);
    expect(rulesOf(page([{ ...IMAGE, maxWidth: 719 }]))).toEqual(['i:block.max-width']);
  });

  it('rejects unknown kinds and unknown fields', () => {
    expect(rulesOf(page([{ id: 'v', kind: 'video' }]))).toEqual(['v:block.kind']);
    expect(rulesOf(page([{ ...TEXT, colour: 'red' }]))).toEqual(['t:block.shape']);
  });

  it('throws a typed error that names the block and the rule', () => {
    const attempt = () => requireValidPage(page([{ ...IMAGE, aspect: [5, 1] }]));
    expect(attempt).toThrow(LayoutError);
    expect(attempt).toThrow(expect.objectContaining({ code: 'layout.invalid-page' }));
    expect(attempt).toThrow(/block "i": image\.aspect-range/);
  });
});
