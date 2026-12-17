/** A small seeded fuzz run (scripts/fuzz): the full run is `yarn layout:fuzz`, reported in docs/layout/FUZZ-REPORT.md. */
import { describe, expect, it } from 'vitest';
import { fuzzPage } from '../scripts/fuzz/pages';
import { formatReport } from '../scripts/fuzz/report';
import { runFuzz } from '../scripts/fuzz/run';
import { solve } from '../src/index';

describe('fuzz run', () => {
  it('finds no violations and no failed edits on small random pages', () => {
    const results = runFuzz({ seed: 4, pages: 6, maxBlocks: 80 });
    const report = formatReport(results, { seed: 4, pages: 6, maxBlocks: 80, totalMs: 0, machine: 'test' });
    expect(results.map((r) => r.violations), report).toEqual(results.map(() => ({})));
    expect(results.flatMap((r) => [...r.identityFailures, ...r.fullSolveFailures])).toEqual([]);
    expect(results.map((r) => r.blocks)).toContain(80);
    expect(report).toContain('| **Violations** | **0** |');
  }, 120_000);

  it('generates valid forms with fields, sections and conditions, and checks each form state', () => {
    const forms = Array.from({ length: 40 }, (_, i) => fuzzPage(4, i, 120)).flatMap((p) => p.blocks).filter((b) => b.kind === 'form');
    const rich = forms.flatMap((f) => f.fields).filter((e) => typeof e !== 'string');
    expect(rich.some((e) => 'section' in e)).toBe(true);
    expect(rich.some((e) => e.when !== undefined && e.when.rules.length > 1)).toBe(true);
    expect(new Set(rich.flatMap((e) => ('type' in e ? [e.type] : []))).size).toBe(10);
    for (const form of forms) expect(() => solve({ format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks: [form] })).not.toThrow();
    const results = runFuzz({ seed: 4, pages: 6, maxBlocks: 80 });
    expect(results.reduce((n, r) => n + r.formStates, 0)).toBeGreaterThan(0);
  }, 120_000);

  it('generates the same pages for the same seed', () => {
    expect(JSON.stringify(fuzzPage(9, 3, 200))).toBe(JSON.stringify(fuzzPage(9, 3, 200)));
    expect(JSON.stringify(fuzzPage(9, 3, 200))).not.toBe(JSON.stringify(fuzzPage(10, 3, 200)));
  });
});
