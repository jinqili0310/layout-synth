import { describe, expect, it } from 'vitest';
import { tipPlace } from '../src/ui/Tip';

const at = (left: number, top: number, w = 30, h = 30) => ({ left, top, right: left + w, bottom: top + h });

describe('tipPlace (R61)', () => {
  it('goes below its element, centred, when there is room', () => {
    expect(tipPlace(at(500, 100), 120, 24, 1180, 800)).toEqual({ left: 455, top: 136 });
  });

  it('slides left to stay inside the window at its right edge, and right at its left edge', () => {
    expect(tipPlace(at(1150, 100), 120, 24, 1180, 800).left).toBe(1180 - 8 - 120);
    expect(tipPlace(at(0, 100), 120, 24, 1180, 800).left).toBe(8);
  });

  it('flips above its element at the window bottom', () => {
    expect(tipPlace(at(500, 770), 120, 24, 1180, 800).top).toBe(770 - 6 - 24);
  });
});
