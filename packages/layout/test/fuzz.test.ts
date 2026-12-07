/** A small seeded fuzz run (scripts/fuzz): the full run is `yarn layout:fuzz`, reported in docs/layout/FUZZ-REPORT.md. */
import { describe, expect, it } from 'vitest';
import { fuzzPage } from '../scripts/fuzz/pages';
import { formatReport } from '../scripts/fuzz/report';
import { runFuzz } from '../scripts/fuzz/run';

describe('fuzz run', () => {
  it('finds no violations and no failed edits on small random pages', () => {
    const results = runFuzz({ seed: 4, pages: 6, maxBlocks: 80 });
    const report = formatReport(results, { seed: 4, pages: 6, maxBlocks: 80, totalMs: 0, machine: 'test' });
    expect(results.map((r) => r.violations), report).toEqual(results.map(() => ({})));
    expect(results.flatMap((r) => [...r.identityFailures, ...r.fullSolveFailures])).toEqual([]);
    expect(results.map((r) => r.blocks)).toContain(80);
    expect(report).toContain('| **Violations** | **0** |');
  }, 120_000);

  it('generates the same pages for the same seed', () => {
    expect(JSON.stringify(fuzzPage(9, 3, 200))).toBe(JSON.stringify(fuzzPage(9, 3, 200)));
    expect(JSON.stringify(fuzzPage(9, 3, 200))).not.toBe(JSON.stringify(fuzzPage(10, 3, 200)));
  });
});
