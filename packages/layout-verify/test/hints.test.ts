/** Layout hints (SPEC 2.6) are costs, not invariants: the verifier checks their values and nothing else. */
import { describe, expect, it } from 'vitest';
import { verify } from '../src/verify';
import type { Block, Page } from '../src/types';
import { constructAlone } from './construct';

const BLOCKS: Block[] = [
  { id: 't', kind: 'text', text: 'Beside the next one.', beside: true, span: 4 },
  { id: 'c', kind: 'card', title: 'Fast', text: 'It ships every day.', span: 12 },
];
const page = (extra: Partial<Page> = {}, blocks: unknown[] = BLOCKS): Page => ({ format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks: blocks as Block[], ...extra });
const codes = (input: Page) => [...new Set(verify(input, constructAlone(page())).violations.map((v) => v.code))].sort();

describe('hints in the verifier', () => {
  it('accepts a layout that ignores every hint', () => {
    expect(codes(page({ variant: 3 }))).toEqual([]);
  });

  it('rejects hint values outside the schema and the limits', () => {
    expect(codes(page({ variant: 4 }))).toEqual(['input.schema']);
    expect(codes(page({}, [{ ...BLOCKS[0], span: 13 }]))).toEqual(['input.schema']);
    expect(codes(page({}, [{ ...BLOCKS[0], span: 0 }]))).toEqual(['input.schema']);
    expect(codes(page({}, [{ id: 'h', kind: 'heading', level: 2, text: 'Title', beside: true }]))).toEqual(['input.schema']);
  });
});
