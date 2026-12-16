/** Image captions (SPEC 3.4, 6.5): the picture is the top P = H - c of the box; crop and cap are judged on P. */
import { describe, expect, it } from 'vitest';
import { verify } from '../src/verify';
import type { Block, Layout, Page, ViolationCode } from '../src/types';
import { constructAlone } from './construct';

const IMAGE: Block = { id: 'i', kind: 'image', src: 'i.jpg', aspect: [4, 3], cropTolerance: 10 };
const LONG = 'Our single origin beans from the hills of Huila, roasted on Tuesday and posted the same day to your door';

function page(blocks: Block[]): Page {
  return { format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks };
}

function codes(input: Page, layout: Layout): Set<ViolationCode> {
  return new Set(verify(input, layout, { maxViolations: 100_000 }).violations.map((v) => v.code));
}

describe('captions in the verifier', () => {
  const captioned = page([{ ...IMAGE, caption: LONG }]);
  const plain = page([IMAGE]);

  it('passes L* of a captioned image, whose box adds the caption lines to the picture', () => {
    expect(verify(captioned, constructAlone(captioned)).violations).toEqual([]);
  });

  it('flags clip.crop when the box leaves no room for the caption, or adds room for one that is absent', () => {
    expect(codes(captioned, constructAlone(plain))).toEqual(new Set(['clip.crop']));
    expect(codes(plain, constructAlone(captioned)).has('clip.crop')).toBe(true);
  });

  it('flags clip.word for a caption word wider than the box measure', () => {
    const input = page([{ ...IMAGE, cropTolerance: 50, caption: 'Wonderful' }]);
    const layout = constructAlone(input);
    const narrow = { ...layout, rows: layout.rows.map((row) => (row.to < 560 ? { ...row, boxes: row.boxes.map((box) => ({ ...box, span: 1 })) } : row)) };
    const words = verify(input, narrow, { maxViolations: 100_000 }).violations.filter((v) => v.code === 'clip.word');
    expect(words.length).toBeGreaterThan(0);
    expect(words[0]?.details).toMatch(/caption/);
  });

  it('rejects a caption over the character limit (schema) and a word over the em limit (input.limit)', () => {
    const rejected = (caption: string) => verify(page([{ ...IMAGE, caption }]), constructAlone(plain)).violations.map((v) => v.code);
    expect(rejected(`${'word '.repeat(40)}x`)).toContain('input.schema');
    expect(rejected('W'.repeat(12))).toContain('input.limit');
  });
});
