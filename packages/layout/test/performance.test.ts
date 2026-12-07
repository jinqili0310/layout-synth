/** Single-width and full-range solve times for the largest page SPEC 2.4 allows. Times are logged for docs/layout/COST.md. */
import { describe, expect, it } from 'vitest';
import { verify } from '@layout-synth/layout-verify';
import { createSolver, serializeLayout } from '../src/index';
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

  it('solves a 1,000-block page across all 2,241 widths in seconds, and the verifier passes it', () => {
    for (const heuristic of HEURISTICS) {
      const solver = createSolver(randomPage(1, 1000, 200, heuristic));
      const started = performance.now();
      const layout = solver.layout();
      const elapsed = performance.now() - started;
      const bytes = serializeLayout(layout).length;
      console.log(`${heuristic.kind === 'golden' ? 'golden' : heuristic.ratio} 320-2560: ${elapsed.toFixed(0)} ms, ${layout.rows.length} instances, ${(bytes / 1e6).toFixed(2)} MB`);
      expect(elapsed).toBeLessThan(20_000);
      expect(bytes).toBeLessThan(10e6);
    }
    const page = randomPage(1, 1000, 200, { kind: 'golden' });
    const layout = createSolver(page).layout();
    const started = performance.now();
    const report = verify(page, layout, { maxViolations: 100 });
    console.log(`verifier on the golden 1,000-block layout: ${(performance.now() - started).toFixed(0)} ms`);
    expect(report.violations).toEqual([]);
  }, 180_000);
});
