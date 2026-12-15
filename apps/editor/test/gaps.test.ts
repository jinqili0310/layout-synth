import { solve, type Block } from '@layout-synth/layout';
import { fuzzPage } from '@layout-synth/layout/fuzz';
import { describe, expect, it } from 'vitest';
import { chromeArea, columnGutters, freeParts, handleRect, hitRect, outside, pageGaps, type GapRect } from '../src/model/gaps';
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
  // 40 fuzzed pages take about 4 s alone, so the default 5 s fails when other suites run in parallel.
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
  }, 20_000);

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

  it('no gap part, hit zone or handle reaches under a selected block\'s chrome', () => {
    const found: string[] = [];
    let checked = 0;
    for (let i = 0; i < 12; i++) {
      const page = fuzzPage(17, i, 16);
      const blocks = new Map<string, Block>(page.blocks.map((b) => [b.id, b]));
      const layout = solve(page);
      for (const w of [390, 820, 1440]) {
        const p = placeLayout(layout, blocks, page, w);
        for (const s of SCALES) {
          for (const box of p.boxes.slice(0, 6)) {
            const keep = chromeArea(box, s);
            for (const g of pageGaps(p)) {
              for (const part of outside(g, keep)) {
                checked++;
                const hit = hitRect(part, [...p.boxes, ...keep], s);
                const handle = handleRect(hit, g.axis, s);
                for (const [name, r] of [['chip', part], ['hit', hit], ['handle', handle]] as const) {
                  for (const o of [...keep, ...p.boxes]) {
                    const by = overlap(r, o);
                    if (by) found.push(`page ${i} at ${w}/${s}: ${name} of ${g.key} under ${keep.includes(o) ? `the chrome of ${box.id}` : 'a box'} by ${by}`);
                  }
                }
                if (overlap(handle, hit) === undefined && handle.width >= 1 && handle.height >= 1) found.push(`page ${i}: handle of ${g.key} outside its gap`);
              }
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
    expect(found.slice(0, 12)).toEqual([]);
  });

  it('the chrome cuts a row gap where it reaches, and the handle centres in the rest', () => {
    const gap: GapRect = { key: 'rowGap-1', role: 'rowGap', x: 0, y: 100, width: 600, height: 24, axis: 'y', grow: 1 };
    const keep = chromeArea({ x: 100, y: 40, width: 200, height: 60 }, 1);
    expect(keep).toEqual([{ x: 80, y: 10, width: 240, height: 110 }, { x: 80, y: 10, width: 300, height: 30 }]);
    const tab = chromeArea({ x: 100, y: 140, width: 60, height: 40 }, 1).slice(1);
    expect(outside(gap, tab).map((r) => [r.key, r.x, r.width])).toEqual([['rowGap-1', 0, 80], ['rowGap-1~1', 380, 220]]);
    expect(outside(gap, keep).map((r) => [r.key, r.x, r.width])).toEqual([['rowGap-1', 0, 80], ['rowGap-1~1', 320, 280]]);
    expect(handleRect(gap, 'y', 1)).toEqual({ x: 286, y: 102, width: 28, height: 20 });
    expect(handleRect({ ...gap, height: 6 }, 'y', 0.5)).toEqual({ x: 272, y: 100, width: 56, height: 6 });
    const margin: GapRect = { key: 'margin-left', role: 'margin', x: 0, y: 0, width: 40, height: 2000, axis: 'x', grow: 1 };
    expect(handleRect(margin, 'x', 1, { top: 600, bottom: 1000 })).toEqual({ x: 10, y: 786, width: 20, height: 28 });
  });
});
