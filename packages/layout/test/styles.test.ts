/** Section layout styles (styles.ts): which styles suit which blocks, what each writes, and that each lays out cleanly. */
import { verify } from '@layout-synth/layout-verify';
import { describe, expect, it } from 'vitest';
import { applyStyle, solve, solveAt, stylesFor, validatePage, type Block, type LayoutPage, type SectionStyle } from '../src/index';

const SHORT = 'Roasted every Tuesday in small batches, and posted the same day.';
const pic = (id: string): Block => ({ id, kind: 'image', src: `${id}.jpg`, aspect: [4, 3] });
const text = (id: string, extra: Partial<Block> = {}): Block => ({ id, kind: 'text', text: SHORT, ...extra } as Block);
const HEADING: Block = { id: 'h', kind: 'heading', level: 2, text: 'Our coffees' };
const PAIRS: Block[] = [HEADING, pic('p1'), text('t1', { beside: true, variant: 2 }), pic('p2'), text('t2'), pic('p3'), text('t3')];

const page = (blocks: Block[]): LayoutPage => ({ format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks });
type Hinted = Block & { beside?: boolean; span?: number };
const shape = (blocks: readonly Block[] | undefined): string => (blocks ?? []).map((b: Hinted) => `${b.id}${b.beside ? '>' : ''}${b.span ?? ''}`).join(' ');
const rows = (input: LayoutPage, w: number): string[] => solveAt(input, w).rows.map((row) => row.boxes.map((box) => box.block).join(','));

describe('section styles', () => {
  it('offers only the styles that suit the blocks', () => {
    expect(stylesFor(PAIRS)).toEqual(['stacked', 'picture-left', 'picture-right', 'zigzag', 'split-third', 'split-two-thirds', 'feature', 'grid-2', 'grid-3', 'banner', 'mosaic']);
    expect(stylesFor([HEADING, text('a'), text('b')])).toEqual(['stacked', 'split-third', 'split-two-thirds', 'grid-2']);
    expect(stylesFor([HEADING])).toEqual([]);
  });

  it('writes beside, span and order only, keeps the heading, and drops every variant', () => {
    expect(shape(applyStyle('picture-right', PAIRS))).toBe('h t16 p1>6 t26 p2>6 t36 p3>6');
    expect(shape(applyStyle('zigzag', PAIRS))).toBe('h p16 t1>6 t26 p2>6 p36 t3>6');
    expect(shape(applyStyle('grid-3', PAIRS))).toBe('h p14 p2>4 p3>4 t14 t2>4 t3>4');
    expect(shape(applyStyle('banner', PAIRS))).toBe('h p112 t1 p2 t2 p3 t3');
    expect(applyStyle('stacked', PAIRS)?.some((b) => b.variant !== undefined)).toBe(false);
    expect(applyStyle('zigzag', [HEADING, pic('p'), text('t')])).toBeUndefined();
  });

  it('stacks one block to a row, even blocks that would pair at no cost', () => {
    const stats: Block[] = [HEADING, { id: 's1', kind: 'number', value: '48h', label: 'From our roaster' }, { id: 's2', kind: 'number', value: '6', label: 'Farms' }];
    expect(rows(page(applyStyle('stacked', stats) ?? []), 1440)).toEqual(['h', 's1', 's2']);
  });

  it('is the same from any order the style itself gave', () => {
    const left = applyStyle('picture-left', PAIRS) ?? [];
    expect(shape(applyStyle('picture-right', left))).toBe(shape(applyStyle('picture-right', PAIRS)));
  });

  it('leaves blocks that stand alone where they are, styling the runs between them', () => {
    const blocks: Block[] = [pic('a'), text('b'), { id: 'd', kind: 'divider' }, text('c'), text('e')];
    expect(shape(applyStyle('picture-right', blocks))).toBe('b6 a>6 d c e');
  });

  it('gives valid pages that lay out with no violation at every width, and on phones lay out as if unhinted', () => {
    const styles: SectionStyle[] = stylesFor(PAIRS);
    for (const style of styles) {
      const styled = page([...(applyStyle(style, PAIRS) ?? []), { ...HEADING, id: 'h2' }, text('z')]);
      expect(validatePage(styled)).toEqual([]);
      expect(verify(styled, solve(styled)).violations).toEqual([]);
      const plain = page(styled.blocks.map(({ beside: _b, span: _s, ...rest }: Hinted) => rest as Block));
      expect(rows(styled, 390)).toEqual(rows(plain, 390));
    }
    expect(new Set(styles.map((style) => rows(page(applyStyle(style, PAIRS) ?? []), 1440).join('|'))).size).toBeGreaterThan(4);
  });
});
