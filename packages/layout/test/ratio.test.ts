/** Ratio rows, sibling ratios and first baselines (SPEC 3.6, 2.5 and 6.5). */
import { describe, expect, it } from 'vitest';
import { compositeParts, firstBaseline, isComposite, type CompositeBlock } from '../src/composite';
import { presetFor } from '../src/data';
import { frameAt } from '../src/frame';
import { nominalSpans, placeRow, siblingRatio, splitWidths } from '../src/ratio';
import { solveAt } from '../src/index';
import type { Box, LayoutPage } from '../src/index';
import { everyComposite } from './composite-blocks';

const golden = presetFor({ kind: 'golden' });
const LONG = 'Small teams ship better software when every change is reviewed and tested before it reaches the people who depend on it.';

describe('sibling ratios', () => {
  it('accepts powers of phi within 2% and rejects what lies between them', () => {
    const powers = golden.ratioPowers;
    expect(siblingRatio(500, 500, powers)).toBe(true);
    expect(siblingRatio(618, 1000, powers)).toBe(true);
    expect(siblingRatio(1000, 382, powers)).toBe(true);
    expect(siblingRatio(1000, 500, powers)).toBe(false);
    expect(siblingRatio(1000, 590, powers)).toBe(false);
  });

  it('gives nominal spans that round the narrow share of the lane half up', () => {
    expect(nominalSpans(12, 1, golden.ratioPowers)).toEqual([7, 5]);
    expect(nominalSpans(12, -1, golden.ratioPowers)).toEqual([5, 7]);
    expect(nominalSpans(12, 2, golden.ratioPowers)).toEqual([9, 3]);
    expect(nominalSpans(8, -2, golden.ratioPowers)).toEqual([2, 6]);
  });

  it('divides a lane at its guide so the two widths are r^k apart and fill the lane', () => {
    for (const w of [560, 820, 1024, 1315, 1920, 2560]) {
      const frame = frameAt(golden, w);
      for (const k of [1, -1, 2, -2] as const) {
        const [a, b] = splitWidths(frame, 'full', k);
        const lane = frame.tier.lanes.full;
        expect(a + b + frame.tier.gutter).toBe((frame.right[lane.last] ?? 0) - (frame.left[lane.first] ?? 0));
        expect(siblingRatio(a, b, golden.ratioPowers), `w ${w} k ${k}`).toBe(true);
        const boxes: [Box, Box] = [{ block: 'a', col: 0, span: 1 }, { block: 'b', col: 1, span: 1 }];
        const placed = placeRow(frame, { lane: 'full', split: k, boxes });
        expect(placed[1]?.x).toBe((placed[0]?.x ?? 0) + a + frame.tier.gutter);
      }
    }
  });

  it('chooses a ratio row for two text-like blocks side by side on a wide screen', () => {
    const page: LayoutPage = {
      format: 'layout-page/1',
      heuristic: { kind: 'golden' },
      blocks: [
        { id: 'a', kind: 'text', text: LONG },
        { id: 'n', kind: 'number', value: '120', label: 'Teams on board' },
      ],
    };
    const row = solveAt(page, 1440).rows.find((r) => r.boxes.length === 2);
    expect(row?.split).toBeDefined();
  });
});

describe('first baselines', () => {
  it('start each composite kind\'s first line where SPEC 2.5 lists it, in half lines', () => {
    const beta = Object.fromEntries(everyComposite('x').filter(isComposite).map((b: CompositeBlock) => [b.kind, firstBaseline(compositeParts(b))]));
    expect(beta).toEqual({
      list: 0, quote: 0, qa: 0, menu: 0, number: 0, price: 0, chart: 0, rating: 0, form: 0, steps: 0,
      buttons: 1, footer: 2, card: 4, divider: -1, banner: -1,
    });
  });
});
