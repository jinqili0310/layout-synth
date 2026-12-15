import { describe, expect, it } from 'vitest';
import { judgeDrop, legalTargets, REASONS, splitPoint, type DropContext, type DropSubject } from '../src/model/dropJudge';
import type { PlacedBox } from '../src/model/geometry';
import type { SplitTarget } from '../src/model/grid';

const box = (id: string, y: number, kind: PlacedBox['kind'] = 'text'): PlacedBox => ({ id, kind, x: 0, y, width: 400, height: 40, col: 0, span: 12, lane: 'full' });
const boxes = [box('h', 0, 'heading'), box('a', 60), box('b', 120), box('k', 180, 'heading'), box('c', 240)];
const split: SplitTarget = { x: 200, kind: 'column', first: 6, second: 6, label: '6 + 6 columns', sideLabel: { left: '6 of 12 columns', right: '6 of 12 columns' } };
const sections: Record<string, string> = { h: 'h', a: 'h', b: 'h', k: 'k', c: 'k' };

function ctx(over: Partial<DropContext> = {}): DropContext {
  return {
    boxes, width: 400, height: 280, pad: 24, hintsApply: true, splitAt: () => split,
    outline: (b, side) => (side === 'left' ? { x0: 0, x1: 200 } : { x0: 224, x1: 400 }),
    order: boxes.map((b) => b.id), name: (id) => `#${id}`, section: (id) => sections[id] ?? 'start', sectionName: (key) => `section ${key}`,
    ...over,
  };
}

describe('judgeDrop', () => {
  it('drops above or below the nearest block by which half the pointer is in', () => {
    expect(judgeDrop(ctx(), { id: 'c', alone: false }, 200, 125)).toMatchObject({ kind: 'drop', target: { id: 'b', where: 'before' }, label: 'Above #b · into section h' });
    expect(judgeDrop(ctx(), { alone: false }, 200, 155)).toMatchObject({ kind: 'drop', target: { id: 'b', where: 'after' }, label: 'Below #b' });
  });

  it('goes beside a block on its outer quarters, labelled with the snapped split', () => {
    const right = judgeDrop(ctx(), { id: 'c', alone: false }, 390, 70);
    expect(right).toMatchObject({ kind: 'drop', target: { id: 'a', where: 'after', beside: true, side: 'right', split }, label: 'Beside #a · 6 of 12 columns' });
    const left = judgeDrop(ctx(), { alone: false }, 10, 70);
    expect(left.kind === 'drop' && left.target.side).toBe('left');
  });

  it('blocks beside drops the solver would ignore, with a reason and no target', () => {
    const at = (c: DropContext, subject: { id?: string; alone: boolean }, x: number, y: number) => judgeDrop(c, subject, x, y);
    expect(at(ctx({ hintsApply: false }), { id: 'c', alone: false }, 390, 70)).toEqual({ kind: 'blocked', reason: REASONS.narrow, near: 'a' });
    expect(at(ctx(), { id: 'k', alone: true }, 390, 70)).toEqual({ kind: 'blocked', reason: REASONS.aloneBeside, near: 'a' });
    expect(at(ctx(), { id: 'c', alone: false }, 390, 10)).toEqual({ kind: 'blocked', reason: REASONS.besideHeading, near: 'h' });
    expect(at(ctx({ splitAt: () => undefined }), { id: 'c', alone: false }, 390, 70)).toEqual({ kind: 'blocked', reason: REASONS.noSplit, near: 'a' });
    expect(at(ctx(), { id: 'a', alone: false }, 390, 70)).toEqual({ kind: 'blocked', reason: REASONS.here, near: 'a' });
  });

  it('splits by depth into the side quarter: a quarter of the row at the outer edge, two thirds at the inner', () => {
    const b = box('a', 60);
    expect(splitPoint(b, 'left', 0)).toBe(100);
    expect(splitPoint(b, 'right', 400)).toBe(300);
    expect(splitPoint(b, 'left', 100)).toBeCloseTo(800 / 3);
    expect(splitPoint(b, 'right', 300)).toBeCloseTo(400 / 3);
    const seen: number[] = [];
    judgeDrop(ctx({ splitAt: (_b, x) => (seen.push(x), split) }), { id: 'c', alone: false }, 400, 70);
    expect(seen).toEqual([300]);
  });

  it('takes the top and bottom edges of a box as above and below, even in its side quarters', () => {
    expect(judgeDrop(ctx(), { id: 'c', alone: false }, 390, 62)).toMatchObject({ kind: 'drop', target: { id: 'a', where: 'before' } });
    expect(judgeDrop(ctx(), { id: 'c', alone: false }, 10, 98)).toMatchObject({ kind: 'drop', target: { id: 'a', where: 'after' } });
    expect(judgeDrop(ctx(), { id: 'c', alone: false }, 10, 2)).toMatchObject({ kind: 'drop', target: { id: 'h', where: 'before' } });
  });

  it('calls a drop that leaves the order unchanged "already here", unless it ends a beside hint', () => {
    expect(judgeDrop(ctx(), { id: 'b', alone: false }, 200, 100)).toEqual({ kind: 'blocked', reason: REASONS.here, near: 'a' });
    expect(judgeDrop(ctx(), { id: 'b', alone: false }, 200, 125)).toEqual({ kind: 'blocked', reason: REASONS.here, near: 'b' });
    expect(judgeDrop(ctx(), { id: 'b', alone: false, beside: true }, 200, 100).kind).toBe('drop');
  });

  it('names the section a block moves into; before a heading it joins the section above', () => {
    expect(judgeDrop(ctx(), { id: 'a', alone: false }, 200, 250)).toMatchObject({ kind: 'drop', label: 'Above #c · into section k' });
    expect(judgeDrop(ctx(), { id: 'c', alone: false }, 200, 185)).toMatchObject({ kind: 'drop', target: { id: 'k', where: 'before' }, label: 'Above #k · into section h' });
    expect(judgeDrop(ctx(), { id: 'a', alone: false }, 200, 5)).toMatchObject({ kind: 'drop', label: 'Above #h · into section start' });
  });

  it('blocks a drop off the page', () => {
    expect(judgeDrop(ctx(), { alone: false }, -5, 70)).toEqual({ kind: 'blocked', reason: REASONS.offPage });
    expect(judgeDrop(ctx(), { alone: false }, 200, 400)).toEqual({ kind: 'blocked', reason: REASONS.offPage });
    expect(judgeDrop(ctx({ boxes: [] }), { alone: false }, 200, 10)).toEqual({ kind: 'blocked', reason: REASONS.offPage });
  });
});

describe('legalTargets', () => {
  const ids = (c: DropContext, s: DropSubject) => legalTargets(c, s).map((t) => t.key);

  it('lists every slot except the two that leave the block where it is, and both sides of every non-heading block', () => {
    expect(ids(ctx(), { id: 'b', alone: false })).toEqual([
      'slot:0', 'slot:1', 'slot:4', 'slot:5', 'beside:a:left', 'beside:a:right', 'beside:c:left', 'beside:c:right',
    ]);
    expect(ids(ctx(), { id: 'b', alone: false, beside: true })).toHaveLength(6 + 4);
    expect(ids(ctx({ hintsApply: false }), { id: 'b', alone: false })).toEqual(['slot:0', 'slot:1', 'slot:4', 'slot:5']);
    expect(ids(ctx(), { id: 'k', alone: true }).every((k) => k.startsWith('slot:'))).toBe(true);
    expect(ids(ctx({ splitAt: () => undefined }), { alone: false }).every((k) => k.startsWith('slot:'))).toBe(true);
  });

  it("keeps the site's top first and its footer last: no slot above the one or below the other", () => {
    const pinned = ctx({ pinned: new Set(['h', 'c']) });
    expect(ids(pinned, { id: 'b', alone: false }).filter((k) => k.startsWith('slot:'))).toEqual(['slot:1', 'slot:4']);
    expect(judgeDrop(pinned, { id: 'b', alone: false }, 200, 5)).toMatchObject({ kind: 'blocked', reason: REASONS.aboveTop });
  });

  it('draws a slot above the next block, the last below the last block, and marks section starts', () => {
    const [first, ...rest] = legalTargets(ctx(), { alone: false });
    expect(first).toMatchObject({ kind: 'slot', line: { y: 0 }, section: true, target: { id: 'h', where: 'before' } });
    expect(rest.find((t) => t.key === 'slot:3')).toMatchObject({ line: { y: 180 }, section: true });
    expect(rest.find((t) => t.key === 'slot:5')).toMatchObject({ line: { y: 280 }, section: false, target: { id: 'c', where: 'after' } });
    expect(rest.find((t) => t.key === 'beside:a:right')).toMatchObject({ outline: { x0: 224, x1: 400, y: 60, height: 40 } });
  });

  it('agrees with judgeDrop everywhere: every drop is a listed target, and each listed target drops as itself', () => {
    for (const subject of [{ id: 'b', alone: false }, { id: 'k', alone: true }, { alone: false }, { id: 'c', alone: false, beside: true }]) {
      for (const c of [ctx(), ctx({ hintsApply: false })]) {
        const targets = legalTargets(c, subject);
        const keys = new Set(targets.map((t) => t.key));
        for (let y = -20; y <= 300; y += 3) {
          for (let x = 0; x <= 400; x += 7) {
            const v = judgeDrop(c, subject, x, y);
            if (v.kind === 'drop') expect(keys.has(v.key)).toBe(true);
          }
        }
        for (const t of targets) {
          const [x, y] = t.kind === 'slot' ? [(t.line.x0 + t.line.x1) / 2, t.line.y + (t.target.where === 'before' ? 2 : -2)] : [(t.zone.x0 + t.zone.x1) / 2, (t.zone.y0 + t.zone.y1) / 2];
          expect(judgeDrop(c, subject, x, y)).toMatchObject({ kind: 'drop', key: t.key });
        }
      }
    }
  });
});
