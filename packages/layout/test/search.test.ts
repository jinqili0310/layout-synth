import { describe, expect, it } from 'vitest';
import { createSolver, defaultLane, layoutAt, serializeLayout, solveAt, type Block, type LayoutPage } from '../src/index';
import { HEURISTICS, randomPage } from './random-page';

function page(blocks: Block[]): LayoutPage {
  return { format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks };
}

const image = (id: string, aspect: [number, number], extra: { minWidth?: number } = {}): Block => ({ id, kind: 'image', src: `${id}.jpg`, aspect, ...extra });
const LONG = Array.from({ length: 120 }, (_, i) => (i % 3 === 0 ? 'storefront' : 'neat')).join(' ');
const ids = (row: { boxes: { block: string }[] }) => row.boxes.map((b) => b.block);

describe('solveAt: hand-checked optima', () => {
  it('puts two equal landscape images side by side, with equal spans, at desktop width', () => {
    const { rows } = solveAt(page([image('a', [16, 9]), image('b', [16, 9])]), 1440);
    expect(rows.map(ids)).toEqual([['a', 'b']]);
    expect(rows[0]?.boxes[0]?.span).toBe(rows[0]?.boxes[1]?.span);
  });

  it('gives a lone paragraph the whole text lane', () => {
    const { rows } = solveAt(page([{ id: 't', kind: 'text', text: LONG }]), 1440);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ lane: 'text', boxes: [{ block: 't', col: 3, span: 6, fontSize: 16 }] });
  });

  it('stacks two long paragraphs rather than setting them in narrow columns', () => {
    const { rows } = solveAt(page([{ id: 's', kind: 'text', text: LONG }, { id: 't', kind: 'text', text: LONG }]), 1440);
    expect(rows.map(ids)).toEqual([['s'], ['t']]);
  });

  it('treats a heading as a hard break in a full-lane row of its own', () => {
    const { rows } = solveAt(page([image('a', [16, 9]), { id: 'h', kind: 'heading', level: 2, text: 'Section' }, image('b', [16, 9])]), 1440);
    expect(rows.map(ids)).toEqual([['a'], ['h'], ['b']]);
    // golden, 12 columns: heading level 2 is 42 px with a 56 px line (presets.json).
    expect(rows[1]).toMatchObject({ lane: 'full', height: 56, boxes: [{ block: 'h', col: 0, span: 12, fontSize: 42 }] });
  });

  it('does not pair an image whose minWidth the shared row cannot give it', () => {
    const blocks = [image('a', [1, 1]), image('b', [1, 1])];
    expect(solveAt(page(blocks), 320).rows.map(ids)).toEqual([['a', 'b']]);
    const wide = [image('a', [1, 1], { minWidth: 224 }), image('b', [1, 1])];
    expect(solveAt(page(wide), 320).rows.map(ids)).toEqual([['a'], ['b']]);
  });

  it('rejects an invalid page or width with a coded error', () => {
    expect(() => solveAt({ format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks: [image('a', [9, 16])] }, 800)).toThrow(expect.objectContaining({ code: 'layout.invalid-page' }));
    expect(() => solveAt(page([]), 319)).toThrow(expect.objectContaining({ code: 'layout.invalid-width' }));
  });

  it('lays out an empty page as no rows at zero cost', () => {
    expect(solveAt(page([]), 800)).toMatchObject({ rows: [], cost: 0 });
  });
});

describe('solveAt: cost and determinism', () => {
  it('costs no more than one block per row (the SPEC 8 construction)', () => {
    for (const w of [320, 559, 560, 918, 1023, 1024, 1440, 2560]) {
      const random = randomPage(w, 60, 80, { kind: 'golden' });
      const solver = createSolver(random);
      const solution = solver.at(w);
      let baseline = 0;
      random.blocks.forEach((block, i) => {
        if (block.kind === 'heading') return;
        const aloneIn = (lane: 'text' | 'wide' | 'full') => {
          const { first, last } = solution.frame.tier.lanes[lane];
          return solver.rowAt(w, i, i + 1, { lane, spans: [last - first + 1] });
        };
        const alone = aloneIn(defaultLane(block.kind)) ?? aloneIn('text');
        if (!alone) throw new Error(`block ${block.id} cannot stand alone at ${w}`);
        baseline += alone.cost;
      });
      expect(solution.cost).toBeLessThanOrEqual(baseline);
      expect(solution.cost).toBeLessThan(baseline);
    }
  });

  it('returns identical bytes for the same page, whatever was solved before', () => {
    const subject = randomPage(11, 200, 60, { kind: 'modular', ratio: 'perfect-fourth' });
    const first = serializeLayout(layoutAt(subject, 918));
    solveAt(randomPage(12, 200, 60, { kind: 'golden' }), 918);
    const copy: LayoutPage = JSON.parse(JSON.stringify(subject));
    expect(serializeLayout(layoutAt(copy, 918))).toBe(first);
  });

  it('writes a single-width layout/2 document in canonical form', () => {
    const text = serializeLayout(layoutAt(page([image('a', [16, 9]), { id: 't', kind: 'text', text: 'Hello' }]), 400));
    expect(text).toMatch(/^\{"format":"layout\/2","frames":\[\{"from":400,"to":400,"frame":\{"columns":4,/);
    expect(text).toContain('"rows":[{"from":400,"to":400,"lane":"text","height":[[400,');
    expect(text).not.toMatch(/\s/);
  });
});

function spansOf(total: number, parts: number): number[][] {
  if (parts === 1) return [[total]];
  const out: number[][] = [];
  for (let first = 1; first < total; first++) for (const rest of spansOf(total - first, parts - 1)) out.push([first, ...rest]);
  return out;
}

/** The cheapest layout by trying every partition into rows of 1-4 boxes, every lane, every span split and every ratio row. */
function bruteForce(solver: ReturnType<typeof createSolver>, w: number, count: number): number {
  const { lanes } = solver.at(w).frame.tier;
  const rowCost = (start: number, end: number): number => {
    let best = Number.POSITIVE_INFINITY;
    for (const lane of ['text', 'wide', 'full'] as const) {
      const columns = lanes[lane].last - lanes[lane].first + 1;
      if (end - start > columns) continue;
      for (const spans of spansOf(columns, end - start)) best = Math.min(best, solver.rowAt(w, start, end, { lane, spans })?.cost ?? best);
      for (const split of [1, -1, 2, -2]) best = Math.min(best, solver.rowAt(w, start, end, { lane, spans: [], split })?.cost ?? best);
    }
    return best;
  };
  const best = [0];
  for (let i = 1; i <= count; i++) {
    best[i] = Number.POSITIVE_INFINITY;
    for (let k = 1; k <= Math.min(4, i); k++) best[i] = Math.min(best[i] ?? 0, (best[i - k] ?? 0) + rowCost(i - k, i));
  }
  return best[count] ?? Number.NaN;
}

describe('solveAt: optimality', () => {
  it('matches an exhaustive search on small pages', () => {
    for (let seed = 0; seed < 24; seed++) {
      const random = randomPage(500 + seed, 7, 40, HEURISTICS[seed % HEURISTICS.length] ?? { kind: 'golden' });
      const subject = { ...random, blocks: random.blocks.filter((b) => b.kind !== 'heading') };
      const solver = createSolver(subject);
      for (const w of [320, 700, 918, 1440]) {
        expect(solver.at(w).cost, `seed ${500 + seed} at ${w}`).toBe(bruteForce(solver, w, subject.blocks.length));
      }
    }
  });
});
