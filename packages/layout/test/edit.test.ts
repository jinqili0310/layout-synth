/**
 * Incremental edits (docs/layout/COST.md section 6): after every edit the layout must be byte-identical to a
 * full solve of the edited page, the diff must turn the previous rows into the new ones, and an edit that is
 * undone must give back the identical layout.
 */
import { describe, expect, it } from 'vitest';
import { createSolver, serializeLayout, solve, type Block, type EditResult, type Layout, type LayoutPage, type Solver } from '../src/index';
import { HEURISTICS, randomBlock, randomMix, seededRandom, type BlockMix, type Random } from '../scripts/fuzz/pages';

function page(seed: number, count: number, mix: BlockMix): LayoutPage {
  const next = seededRandom(seed);
  const heuristic = HEURISTICS[seed % HEURISTICS.length] ?? { kind: 'golden' };
  return { format: 'layout-page/1', heuristic, blocks: Array.from({ length: count }, (_, i) => randomBlock(next, `b${i}`, mix)) };
}

let fresh = 0;
const newBlock = (next: Random, mix: BlockMix): Block => randomBlock(next, `n${fresh++}`, mix);

/** One random edit of any kind at a random place, including the ends of the page. */
function randomEdit(solver: Solver, next: Random, mix: BlockMix): EditResult {
  const n = solver.page.blocks.length;
  const at = (span: number) => (next() < 0.15 ? (next() < 0.5 ? 0 : span) : Math.floor(next() * (span + 1)));
  const roll = n === 0 ? 0 : next();
  if (roll < 0.3) return solver.insert(at(n), newBlock(next, mix));
  if (roll < 0.5) return solver.delete(Math.min(at(n - 1), n - 1));
  if (roll < 0.65) return solver.update(Math.min(at(n - 1), n - 1), newBlock(next, mix));
  if (roll < 0.8) return solver.move(Math.min(at(n - 1), n - 1), Math.min(at(n - 1), n - 1));
  const index = at(n);
  const deleteCount = Math.floor(next() * Math.min(4, n - index + 1));
  return solver.splice(index, deleteCount, Array.from({ length: Math.floor(next() * 4) }, () => newBlock(next, mix)));
}

function applyDiff(before: Layout, result: EditResult): string {
  const rows = [...before.rows];
  for (const diff of result.diff) rows.splice(diff.index, diff.deleteCount, ...diff.rows);
  return serializeLayout({ ...result.layout, rows });
}

describe('edits equal a full solve of the edited page', () => {
  const mixes: BlockMix[] = [
    { headings: 0, images: 0.4, bounds: 0.1 },
    { headings: 0.1, images: 0.3, bounds: 0.1 },
    { headings: 0.3, images: 0.25, bounds: 0.3 },
    { headings: 0.1, images: 0.2, composites: 0.4, bounds: 0.1 },
    { headings: 0.1, images: 0.3, composites: 0.2, bounds: 0.1, hints: 0.3 },
  ];
  mixes.forEach((mix, m) => {
    it(`random edit sequences, headings ${mix.headings}, hints ${mix.hints ?? 0}`, () => {
      for (const seed of [m * 10 + 1, m * 10 + 2]) {
        const next = seededRandom(seed + 100);
        const solver = createSolver(page(seed, 30 + seed % 40, mix));
        let before = solver.layout();
        for (let e = 0; e < 10; e++) {
          const result = randomEdit(solver, next, mix);
          const text = serializeLayout(result.layout);
          expect(text, `seed ${seed}, edit ${e}`).toBe(serializeLayout(solve(solver.page)));
          expect(applyDiff(before, result), `seed ${seed}, edit ${e}: diff`).toBe(text);
          before = result.layout;
        }
      }
    }, 120_000);
  });
  it('small pages, edits at the ends and next to headings', () => {
    // The stopping test once stopped early when a heading or the page start ended its scan just before the edit.
    for (let seed = 1; seed <= 30; seed++) {
      const mix = { headings: [0, 0.3, 0.5][seed % 3] ?? 0, images: 0.4, bounds: 0.2 };
      const next = seededRandom(seed * 31);
      const solver = createSolver(page(seed, 1 + (seed % 12), mix));
      solver.layout();
      for (let e = 0; e < 8; e++) {
        const n = solver.page.blocks.length;
        const end = (span: number) => (next() < 0.5 ? Math.min(span, Math.floor(next() * 2)) : Math.max(0, span - Math.floor(next() * 2)));
        const result = n === 0 || next() < 0.5 ? solver.insert(end(n), newBlock(next, mix)) : solver.delete(end(n - 1));
        expect(serializeLayout(result.layout), `seed ${seed}, edit ${e}`).toBe(serializeLayout(solve(solver.page)));
      }
    }
  }, 120_000);
});

describe('undoing an edit gives back the identical layout', () => {
  it('insert then delete, at every kind of position, with and without headings or hints', () => {
    for (const [seed, mix] of [[5, { headings: 0, images: 0.4, bounds: 0.2 }], [6, { headings: 0.1, images: 0.3, bounds: 0 }], [7, { headings: 0.1, images: 0.2, composites: 0.4, bounds: 0 }], [8, { headings: 0.1, images: 0.3, composites: 0.2, bounds: 0.1, hints: 0.3 }]] as const) {
      const next = seededRandom(seed);
      const solver = createSolver(page(seed, 60, mix));
      const original = serializeLayout(solver.layout());
      for (const index of [0, 1, 17, 30, 59, 60]) {
        solver.insert(index, newBlock(next, mix));
        expect(serializeLayout(solver.delete(index).layout), `insert-delete at ${index}`).toBe(original);
      }
    }
  });

  it('delete then re-insert, update and restore, and move there and back', () => {
    const mix = { headings: 0.05, images: 0.4, bounds: 0.1 };
    const solver = createSolver(page(9, 50, mix));
    const original = serializeLayout(solver.layout());
    const block = solver.page.blocks[20];
    if (!block) throw new Error('page too short');
    solver.delete(20);
    expect(serializeLayout(solver.insert(20, block).layout)).toBe(original);
    solver.update(20, newBlock(seededRandom(1), mix));
    expect(serializeLayout(solver.update(20, block).layout)).toBe(original);
    solver.move(3, 40);
    expect(serializeLayout(solver.move(40, 3).layout)).toBe(original);
  });

  it('empties a page and fills it again', () => {
    const solver = createSolver(page(12, 6, { headings: 0.2, images: 0.4, bounds: 0 }));
    const blocks = [...solver.page.blocks];
    const original = serializeLayout(solver.layout());
    expect(solver.splice(0, 6, []).layout.rows).toEqual([]);
    expect(serializeLayout(solver.splice(0, 0, blocks).layout)).toBe(original);
  });
});

describe('edit errors', () => {
  const solver = createSolver(page(3, 10, { headings: 0.1, images: 0.3, bounds: 0 }));
  const original = serializeLayout(solver.layout());
  const text = (id: string): Block => ({ id, kind: 'text', text: 'Hello' });

  it('rejects ranges outside the page, and moves of missing blocks', () => {
    expect(() => solver.splice(11, 0, [])).toThrow(expect.objectContaining({ code: 'layout.invalid-edit' }));
    expect(() => solver.splice(8, 3, [])).toThrow(expect.objectContaining({ code: 'layout.invalid-edit' }));
    expect(() => solver.move(0, 10)).toThrow(expect.objectContaining({ code: 'layout.invalid-edit' }));
  });

  it('rejects invalid blocks and duplicate ids, and leaves the page and layout as they were', () => {
    expect(() => solver.insert(0, text('b3'))).toThrow(expect.objectContaining({ code: 'layout.invalid-page' }));
    expect(() => solver.insert(0, { id: 'x', kind: 'image', src: 'x', aspect: [9, 16] })).toThrow(expect.objectContaining({ code: 'layout.invalid-page' }));
    expect(() => solver.splice(0, 0, [text('y'), text('y')])).toThrow(expect.objectContaining({ code: 'layout.invalid-page' }));
    expect(solver.page.blocks).toHaveLength(10);
    expect(serializeLayout(solver.layout())).toBe(original);
  });

  it('allows an update that keeps the replaced block id', () => {
    expect(() => solver.update(3, text('b3'))).not.toThrow();
  });
});

describe('edit timing on a 990-block page', () => {
  for (const mix of [{ headings: 0, images: 0.4, bounds: 0.1 }, { headings: 0.1, images: 0.4, bounds: 0.1 }]) {
    it(`headings ${mix.headings}: single edits stay interactive`, () => {
      const next = seededRandom(77);
      const solver = createSolver(page(77, 990, mix));
      solver.layout();
      const times: number[] = [];
      for (let e = 0; e < 12; e++) {
        const started = performance.now();
        randomEdit(solver, next, mix);
        times.push(performance.now() - started);
      }
      const sorted = [...times].sort((a, b) => a - b);
      console.log(`headings ${mix.headings}: edit ms median ${sorted[6]?.toFixed(1)}, max ${sorted.at(-1)?.toFixed(1)} (${times.map((t) => t.toFixed(0)).join(', ')})`);
      expect(serializeLayout(solver.layout())).toBe(serializeLayout(solve(solver.page)));
      expect(sorted[6]).toBeLessThan(1000);
    }, 120_000);
  }
});
