import { describe, expect, it } from 'vitest';
import { judgeDrop, REASONS, splitPoint, type DropContext } from '../src/model/dropJudge';
import type { PlacedBox } from '../src/model/geometry';
import type { SplitTarget } from '../src/model/grid';

const box = (id: string, y: number, kind: PlacedBox['kind'] = 'text'): PlacedBox => ({ id, kind, x: 0, y, width: 400, height: 40, col: 0, span: 12 });
const boxes = [box('h', 0, 'heading'), box('a', 60), box('b', 120), box('k', 180, 'heading'), box('c', 240)];
const split: SplitTarget = { x: 200, kind: 'column', first: 6, second: 6, label: '6 + 6 columns', sideLabel: { left: '6 of 12 columns', right: '6 of 12 columns' } };
const sections: Record<string, string> = { h: 'h', a: 'h', b: 'h', k: 'k', c: 'k' };

function ctx(over: Partial<DropContext> = {}): DropContext {
  return {
    boxes, width: 400, height: 280, pad: 24, hintsApply: true, splitAt: () => split,
    order: boxes.map((b) => b.id), name: (id) => `#${id}`, section: (id) => sections[id] ?? 'start', sectionName: (key) => `section ${key}`,
    ...over,
  };
}

describe('judgeDrop', () => {
  it('drops above or below the nearest block by which half the pointer is in', () => {
    expect(judgeDrop(ctx(), { id: 'c', heading: false }, 200, 125)).toEqual({ kind: 'drop', target: { id: 'b', where: 'before' }, label: 'Above #b · into section h' });
    expect(judgeDrop(ctx(), { heading: false }, 200, 155)).toEqual({ kind: 'drop', target: { id: 'b', where: 'after' }, label: 'Below #b' });
  });

  it('goes beside a block on its outer quarters, labelled with the snapped split', () => {
    const right = judgeDrop(ctx(), { id: 'c', heading: false }, 390, 70);
    expect(right).toEqual({ kind: 'drop', target: { id: 'a', where: 'after', beside: true, side: 'right', split }, label: 'Beside #a · 6 of 12 columns' });
    const left = judgeDrop(ctx(), { heading: false }, 10, 70);
    expect(left.kind === 'drop' && left.target.side).toBe('left');
  });

  it('blocks beside drops the solver would ignore, with a reason and no target', () => {
    const at = (c: DropContext, subject: { id?: string; heading: boolean }, x: number, y: number) => judgeDrop(c, subject, x, y);
    expect(at(ctx({ hintsApply: false }), { id: 'c', heading: false }, 390, 70)).toEqual({ kind: 'blocked', reason: REASONS.narrow, near: 'a' });
    expect(at(ctx(), { id: 'k', heading: true }, 390, 70)).toEqual({ kind: 'blocked', reason: REASONS.headingBeside, near: 'a' });
    expect(at(ctx(), { id: 'c', heading: false }, 390, 10)).toEqual({ kind: 'blocked', reason: REASONS.besideHeading, near: 'h' });
    expect(at(ctx({ splitAt: () => undefined }), { id: 'c', heading: false }, 390, 70)).toEqual({ kind: 'blocked', reason: REASONS.noSplit, near: 'a' });
    expect(at(ctx(), { id: 'a', heading: false }, 390, 70)).toEqual({ kind: 'blocked', reason: REASONS.here, near: 'a' });
  });

  it('splits by depth into the side quarter: a quarter of the row at the outer edge, two thirds at the inner', () => {
    const b = box('a', 60);
    expect(splitPoint(b, 'left', 0)).toBe(100);
    expect(splitPoint(b, 'right', 400)).toBe(300);
    expect(splitPoint(b, 'left', 100)).toBeCloseTo(800 / 3);
    expect(splitPoint(b, 'right', 300)).toBeCloseTo(400 / 3);
    const seen: number[] = [];
    judgeDrop(ctx({ splitAt: (_b, x) => (seen.push(x), split) }), { id: 'c', heading: false }, 400, 70);
    expect(seen).toEqual([300]);
  });

  it('takes the top and bottom edges of a box as above and below, even in its side quarters', () => {
    expect(judgeDrop(ctx(), { id: 'c', heading: false }, 390, 62)).toMatchObject({ kind: 'drop', target: { id: 'a', where: 'before' } });
    expect(judgeDrop(ctx(), { id: 'c', heading: false }, 10, 98)).toMatchObject({ kind: 'drop', target: { id: 'a', where: 'after' } });
    expect(judgeDrop(ctx(), { id: 'c', heading: false }, 10, 2)).toMatchObject({ kind: 'drop', target: { id: 'h', where: 'before' } });
  });

  it('calls a drop that leaves the order unchanged "already here", unless it ends a beside hint', () => {
    expect(judgeDrop(ctx(), { id: 'b', heading: false }, 200, 100)).toEqual({ kind: 'blocked', reason: REASONS.here, near: 'a' });
    expect(judgeDrop(ctx(), { id: 'b', heading: false }, 200, 125)).toEqual({ kind: 'blocked', reason: REASONS.here, near: 'b' });
    expect(judgeDrop(ctx(), { id: 'b', heading: false, beside: true }, 200, 100).kind).toBe('drop');
  });

  it('names the section a block moves into; before a heading it joins the section above', () => {
    expect(judgeDrop(ctx(), { id: 'a', heading: false }, 200, 250)).toMatchObject({ kind: 'drop', label: 'Above #c · into section k' });
    expect(judgeDrop(ctx(), { id: 'c', heading: false }, 200, 185)).toMatchObject({ kind: 'drop', target: { id: 'k', where: 'before' }, label: 'Above #k · into section h' });
    expect(judgeDrop(ctx(), { id: 'a', heading: false }, 200, 5)).toMatchObject({ kind: 'drop', label: 'Above #h · into section start' });
  });

  it('blocks a drop off the page', () => {
    expect(judgeDrop(ctx(), { heading: false }, -5, 70)).toEqual({ kind: 'blocked', reason: REASONS.offPage });
    expect(judgeDrop(ctx(), { heading: false }, 200, 400)).toEqual({ kind: 'blocked', reason: REASONS.offPage });
    expect(judgeDrop(ctx({ boxes: [] }), { heading: false }, 200, 10)).toEqual({ kind: 'blocked', reason: REASONS.offPage });
  });
});
