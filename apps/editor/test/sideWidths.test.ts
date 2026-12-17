import { describe, expect, it } from 'vitest';
import { sideBounds } from '../src/ui/sideWidths';

describe('sideBounds', () => {
  it('lets a panel widen only while the canvas keeps its minimum beside the other panel', () => {
    expect(sideBounds('left', 1440, 288)).toEqual({ min: 200, max: 400 });
    expect(sideBounds('right', 1200, 240)).toEqual({ min: 272, max: 480 });
    expect(sideBounds('right', 1100, 240)).toEqual({ min: 272, max: 380 });
  });

  it('never clamps a panel below its default, so a narrow window keeps its layout', () => {
    expect(sideBounds('left', 820, 288)).toEqual({ min: 200, max: 240 });
    expect(sideBounds('right', 820, 240)).toEqual({ min: 272, max: 288 });
  });
});
