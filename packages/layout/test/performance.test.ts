/** Single-width solve time for the largest page SPEC 2.4 allows. Times are logged for docs/layout/COST.md. */
import { describe, expect, it } from 'vitest';
import { createSolver } from '../src/index';
import { HEURISTICS, randomPage } from './random-page';

const WIDTHS = [320, 918, 1440, 2560];

describe('performance', () => {
  it('solves a 1,000-block page at one width well inside a second', () => {
    for (const heuristic of HEURISTICS) {
      const solver = createSolver(randomPage(1, 1000, 200, heuristic));
      for (const w of WIDTHS) {
        const started = performance.now();
        const { rows } = solver.at(w);
        const elapsed = performance.now() - started;
        console.log(`${heuristic.kind === 'golden' ? 'golden' : heuristic.ratio} w=${w}: ${elapsed.toFixed(1)} ms, ${rows.length} rows`);
        expect(rows.length).toBeGreaterThan(0);
        expect(elapsed).toBeLessThan(1000);
      }
    }
  });
});
