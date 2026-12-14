import { solve, type Block } from '@layout-synth/layout';
import { fuzzPage } from '@layout-synth/layout/fuzz';
import { describe, expect, it } from 'vitest';
import { columnGutters, freeParts, hitRect, pageGaps, type GapRect } from '../src/model/gaps';
import { placeLayout, type Placement } from '../src/model/geometry';

type Rect = Pick<GapRect, 'x' | 'y' | 'width' | 'height'>;

/** The area two rectangles share, when it is at least 1 px each way. */
function overlap(a: Rect, b: Rect): string | undefined {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w >= 1 && h >= 1 ? `${w.toFixed(1)}x${h.toFixed(1)}` : undefined;
}

const WIDTHS = [320, 390, 600, 820, 1024, 1315, 1440, 1920, 2560];
const SCALES = [1, 0.62, 0.35];

function problems(p: Placement, where: string): string[] {
  const out: string[] = [];
  for (const g of [...pageGaps(p), ...columnGutters(p)]) {
    if (g.width <= 0 || g.height <= 0) out.push(`${where} ${g.key} is empty`);
    if (g.x < 0 || g.x + g.width > p.w || g.y < 0 || g.y + g.height > p.height) out.push(`${where} ${g.key} leaves the page`);
    for (const b of p.boxes) {
      const chip = overlap(g, b);
      if (chip) out.push(`${where} ${g.key} covers ${b.id} by ${chip}`);
      for (const s of SCALES) {
        const hit = overlap(hitRect(g, p.boxes, s), b);
        if (hit) out.push(`${where} hit zone of ${g.key} at scale ${s} covers ${b.id} by ${hit}`);
      }
    }
  }
  return out;
}

describe('gaps are empty space', () => {
  it('no gap chip and no hit zone covers a box, over fuzzed pages, widths, proportions, densities and offsets', () => {
    const found: string[] = [];
    let gaps = 0;
    for (let i = 0; i < 40; i++) {
      const page = fuzzPage(11, i, 24);
      const blocks = new Map<string, Block>(page.blocks.map((b) => [b.id, b]));
      const layout = solve(page);
      for (const w of WIDTHS) {
        const p = placeLayout(layout, blocks, page, w);
        gaps += pageGaps(p).length;
        found.push(...problems(p, `page ${i} at ${w}`));
      }
    }
    expect(gaps).toBeGreaterThan(1000);
    expect(found.slice(0, 12)).toEqual([]);
  });

  it('a strip splits around every box that crosses it', () => {
    const margin = { x: 0, y: 0, width: 40, height: 300 };
    const boxes = [{ x: 0, y: 50, width: 400, height: 20 }, { x: 30, y: 100, width: 100, height: 50 }, { x: 60, y: 0, width: 100, height: 300 }];
    expect(freeParts(margin, 'y', boxes).map((r) => [r.y, r.height])).toEqual([[0, 50], [70, 30], [150, 150]]);
    expect(freeParts({ x: 0, y: 0, width: 300, height: 10 }, 'x', [{ x: 100, y: 5, width: 50, height: 50 }]).map((r) => [r.x, r.width])).toEqual([[0, 100], [150, 150]]);
  });

  it('a hit zone grows to 8 screen px only into free space', () => {
    const gap: GapRect = { key: 'rowGap-1', role: 'rowGap', x: 0, y: 100, width: 300, height: 8, axis: 'y', grow: 1 };
    const above = { x: 0, y: 0, width: 300, height: 100 };
    const below = { x: 0, y: 108, width: 300, height: 50 };
    expect(hitRect(gap, [], 0.5)).toMatchObject({ y: 96, height: 16 });
    expect(hitRect(gap, [above, below], 0.5)).toMatchObject({ y: 100, height: 8 });
    expect(hitRect(gap, [above], 0.5)).toMatchObject({ y: 100, height: 16 });
  });
});
