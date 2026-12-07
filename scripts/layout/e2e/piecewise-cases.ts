/**
 * Writes the inputs of e2e/layout-03-piecewise.cjs: whole-range layouts from solve(page) for the mixed
 * sample page (golden ratio and a modular scale) and a 200-block random page, as page.json and layout.json,
 * plus cases.json with, per page, the piece count, the solve time, which piece covers each screenshot width,
 * and how many widths were read back with evaluateLayout and differed from a fresh one-width search.
 *
 *   tsx scripts/layout/e2e/piecewise-cases.ts <out-dir>
 *
 * It uses the solver only; the e2e script checks every layout with the verifier's CLI at every width.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createSolver, evaluateLayout, serializeLayout, solve, type LayoutPage } from '@storefront/layout';
import { randomPage } from '../../../packages/layout/test/random-page.ts';
import { samplePage } from './sample-page.ts';

/** Both sides of each tier boundary, a phone, a laptop, the golden content cap and the widest viewport. */
export const SHOT_WIDTHS = [320, 375, 559, 560, 1023, 1024, 1440, 1441, 2560];

export interface PiecewiseCase {
  slug: string;
  name: string;
  blocks: number;
  pieces: number;
  solveMs: number;
  checkedWidths: number;
  mismatches: number[];
  deterministic: boolean;
  pieceAt: Record<string, string>;
}

function sameRows(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Compares evaluateLayout against a one-width search at every width (or every step-th width). */
function readBack(page: LayoutPage, layout: ReturnType<typeof solve>, step: number): { checked: number; mismatches: number[] } {
  const solver = createSolver(page);
  const mismatches: number[] = [];
  let checked = 0;
  for (let w = 320; w <= 2560; w += step) {
    const fresh = solver.at(w).rows.map(({ lane, height, boxes }) => ({ lane, height, boxes }));
    if (!sameRows(evaluateLayout(layout, w).rows, fresh)) mismatches.push(w);
    checked += 1;
  }
  return { checked, mismatches };
}

function solveCase(dir: string, slug: string, name: string, page: LayoutPage, step: number): PiecewiseCase {
  const start = performance.now();
  const layout = solve(page);
  const solveMs = Math.round(performance.now() - start);
  const bytes = serializeLayout(layout);
  mkdirSync(join(dir, slug), { recursive: true });
  writeFileSync(join(dir, slug, 'page.json'), JSON.stringify(page));
  writeFileSync(join(dir, slug, 'layout.json'), bytes);
  const { checked, mismatches } = readBack(page, layout, step);
  const pieceAt: Record<string, string> = {};
  for (const w of SHOT_WIDTHS) {
    const { piece } = evaluateLayout(layout, w);
    pieceAt[w] = `${piece.from}-${piece.to}`;
  }
  return {
    slug, name, blocks: page.blocks.length, pieces: layout.pieces.length, solveMs, checkedWidths: checked,
    mismatches, deterministic: serializeLayout(solve(page)) === bytes, pieceAt,
  };
}

function main(): void {
  const dir = process.argv[2];
  if (!dir) throw new Error('usage: piecewise-cases.ts <out-dir>');
  const cases = [
    solveCase(dir, 'sample-golden', 'the mixed sample page, golden ratio', samplePage('golden'), 1),
    solveCase(dir, 'sample-major-third', 'the mixed sample page, major third', samplePage('major-third'), 1),
    solveCase(dir, 'random-200', 'a 200-block random page, golden ratio', randomPage(3, 200, 60, { kind: 'golden' }), 7),
  ];
  writeFileSync(join(dir, 'cases.json'), JSON.stringify({ widths: SHOT_WIDTHS, cases }, null, 2));
}

main();
