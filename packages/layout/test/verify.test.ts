/**
 * The solver's single-width output, checked by the independent verifier. A layoutAt(page, w) document
 * covers w alone, so every other width reports missing frames and blocks by design; nothing may be reported at w.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verify, type Violation } from '@layout-synth/layout-verify';
import { describe, expect, it } from 'vitest';
import { layoutAt, serializeLayout, type LayoutPage } from '../src/index';
import { HEURISTICS, randomPage } from './random-page';

/** Every tier boundary, the tightest cap (918) and common viewport widths. */
const WIDTHS = [320, 375, 400, 559, 560, 768, 918, 1023, 1024, 1280, 1440, 1920, 2560];
const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const FIXTURE = join(REPO, 'packages/layout-verify/test/fixtures/page.json');

function violationsAt(page: LayoutPage, w: number): Violation[] {
  const report = verify(page, layoutAt(page, w), { maxViolations: 100_000 });
  return report.violations.filter((v) => v.from <= w && w <= v.to);
}

function describeFailures(violations: Violation[]): string {
  return violations.slice(0, 5).map((v) => `${v.code} ${v.block ?? ''} ${v.from}-${v.to}: ${v.details}`).join('\n');
}

describe('solver output passes layout-verify at its width', () => {
  const fixture = JSON.parse(readFileSync(FIXTURE, 'utf8')) as LayoutPage;

  it.each(WIDTHS)('the verifier fixture page at %i px', (w) => {
    const found = violationsAt(fixture, w);
    expect(found, describeFailures(found)).toEqual([]);
  });

  HEURISTICS.forEach((heuristic, h) => {
    it(`random pages in ${heuristic.kind === 'golden' ? 'golden' : heuristic.ratio} at every listed width`, () => {
      for (const [i, w] of WIDTHS.entries()) {
        const page = randomPage(1000 * h + i, 80, 120, heuristic);
        const found = violationsAt(page, w);
        expect(found, `seed ${1000 * h + i} at ${w}:\n${describeFailures(found)}`).toEqual([]);
      }
    });
  });

  it('passes through the CLI (yarn layout:verify) at the tightest width', () => {
    const page = randomPage(918, 120, 80, { kind: 'golden' });
    const dir = mkdtempSync(join(tmpdir(), 'layout-solve-'));
    writeFileSync(join(dir, 'page.json'), JSON.stringify(page));
    writeFileSync(join(dir, 'layout.json'), serializeLayout(layoutAt(page, 918)));
    const tsx = join(REPO, 'node_modules/.bin/tsx');
    const run = spawnSync(tsx, ['packages/layout-verify/src/cli.ts', join(dir, 'page.json'), join(dir, 'layout.json'), '--json', '--max', '100000'], { cwd: REPO, encoding: 'utf8' });
    const report = JSON.parse(run.stdout) as { counts: Record<string, number>; violations: Violation[] };
    expect(Object.keys(report.counts).sort()).toEqual(['coverage.blocks', 'coverage.width']);
    expect(report.violations.every((v) => v.to < 918 || v.from > 918)).toBe(true);
  });
});
