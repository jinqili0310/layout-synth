/**
 * solve(page): the per-width optimum at every width from 320 to 2560, as canonical pieces. The reference is
 * createSolver(page).at(w); the piecewise layout must agree with it exactly, and pass the independent
 * verifier at every width.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { verify, type Violation } from '@storefront/layout-verify';
import { describe, expect, it } from 'vitest';
import { createSolver, evaluateLayout, frameRecord, serializeLayout, solve, type Layout, type LayoutPage, type Solver } from '../src/index';
import { HEURISTICS, randomPage } from './random-page';

const FIXTURE = fileURLToPath(new URL('../../layout-verify/test/fixtures/page.json', import.meta.url));
const ALL_WIDTHS = Array.from({ length: 2241 }, (_, i) => 320 + i);
const nameOf = (h: LayoutPage['heuristic']) => (h.kind === 'golden' ? 'golden' : h.ratio);

function expected(solver: Solver, w: number): string {
  const { frame, rows } = solver.at(w);
  return JSON.stringify({ frame: frameRecord(frame), rows: rows.map(({ lane, height, boxes }) => ({ lane, height, boxes })) });
}

function actual(layout: Layout, w: number): string {
  const { piece, rows } = evaluateLayout(layout, w);
  return JSON.stringify({ frame: piece.frame, rows });
}

function mismatches(solver: Solver, layout: Layout, widths: Iterable<number>): number[] {
  const wrong: number[] = [];
  for (const w of widths) if (actual(layout, w) !== expected(solver, w)) wrong.push(w);
  return wrong;
}

/** Every 17th width, plus each piece's ends and each height step, with their neighbours. */
function denseWidths(layout: Layout): Set<number> {
  const widths = new Set(ALL_WIDTHS.filter((w) => w % 17 === 0));
  const near = (w: number) => [w - 1, w, w + 1].filter((x) => x >= 320 && x <= 2560).forEach((x) => widths.add(x));
  for (const piece of layout.pieces) {
    near(piece.from);
    near(piece.to);
    for (const row of piece.rows) for (const [w] of row.height) near(w);
  }
  return widths;
}

function describeFailures(violations: Violation[]): string {
  return violations.slice(0, 5).map((v) => `${v.code} ${v.block ?? ''} ${v.from}-${v.to}: ${v.details}`).join('\n');
}

describe('solve: exactness against the per-width optimum', () => {
  HEURISTICS.forEach((heuristic, h) => {
    it(`${nameOf(heuristic)}: small pages agree with at(w) at every width from 320 to 2560`, () => {
      for (const [seed, count, words] of [[10 + h, 12, 30], [20 + h, 40, 90]] as const) {
        const solver = createSolver(randomPage(seed, count, words, heuristic));
        const wrong = mismatches(solver, solver.layout(), ALL_WIDTHS);
        expect(wrong, `seed ${seed}: first differing widths`).toEqual([]);
      }
    });
  });

  [HEURISTICS[0], HEURISTICS[5]].forEach((heuristic, i) => {
    if (!heuristic) return;
    it(`${nameOf(heuristic)}: a 300-block page agrees with at(w) at every piece edge, height step and every 17th width`, () => {
      const solver = createSolver(randomPage(31 + i, 300, 150, heuristic));
      const layout = solver.layout();
      const widths = denseWidths(layout);
      expect(widths.size).toBeGreaterThan(400);
      expect(mismatches(solver, layout, widths)).toEqual([]);
    });
  });

  it('agrees on the verifier fixture page at every width', () => {
    const solver = createSolver(JSON.parse(readFileSync(FIXTURE, 'utf8')));
    expect(mismatches(solver, solver.layout(), ALL_WIDTHS)).toEqual([]);
  });
});

describe('solve: the verifier passes the whole layout', () => {
  it('on the verifier fixture page', () => {
    const page = JSON.parse(readFileSync(FIXTURE, 'utf8')) as LayoutPage;
    const report = verify(page, solve(page), { maxViolations: 100 });
    expect(report.violations, describeFailures(report.violations)).toEqual([]);
  });

  HEURISTICS.forEach((heuristic, h) => {
    it(`on random pages in ${nameOf(heuristic)}, at every width and device aspect`, () => {
      for (const seed of [700 + h, 800 + h]) {
        const page = randomPage(seed, 120, 120, heuristic);
        const report = verify(page, solve(page), { maxViolations: 100 });
        expect(report.violations, `seed ${seed}:\n${describeFailures(report.violations)}`).toEqual([]);
      }
    });
  });
});

describe('solve: canonical form', () => {
  const page = randomPage(41, 150, 100, { kind: 'golden' });
  const layout = solve(page);
  const text = serializeLayout(layout);

  it('is already canonical: serialising is plain JSON, and re-serialising is a no-op', () => {
    expect(JSON.stringify(layout)).toBe(text);
    expect(serializeLayout(JSON.parse(text) as Layout)).toBe(text);
  });

  it('is deterministic', () => {
    expect(serializeLayout(solve(structuredClone(page)))).toBe(text);
  });

  it('never splits a piece where only heights change, and never repeats a height step', () => {
    const structure = (p: Layout['pieces'][number]) => JSON.stringify([p.frame, p.rows.map((r) => [r.lane, r.boxes])]);
    layout.pieces.forEach((piece, i) => {
      const next = layout.pieces[i + 1];
      if (next) {
        expect(next.from).toBe(piece.to + 1);
        expect(structure(next)).not.toBe(structure(piece));
      }
      for (const row of piece.rows) {
        expect(row.height[0]?.[0]).toBe(piece.from);
        row.height.forEach(([w, h], k) => {
          const before = row.height[k - 1];
          if (before) expect(w > before[0] && h !== before[1]).toBe(true);
          expect(w).toBeLessThanOrEqual(piece.to);
        });
      }
    });
    expect(layout.pieces[0]?.from).toBe(320);
    expect(layout.pieces.at(-1)?.to).toBe(2560);
  });

  it('lays out an empty page as one empty piece per tier', () => {
    const empty = solve({ format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks: [] });
    expect(empty.pieces.map((p) => [p.from, p.to, p.rows.length])).toEqual([[320, 559, 0], [560, 1023, 0], [1024, 2560, 0]]);
  });

  it('rejects an invalid page with a coded error', () => {
    expect(() => solve({ format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks: [{ id: 'x', kind: 'image', src: 'x', aspect: [9, 16] }] }))
      .toThrow(expect.objectContaining({ code: 'layout.invalid-page' }));
  });
});
