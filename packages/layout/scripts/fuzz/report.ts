/** The fuzz run's Markdown report: totals, violations by kind, identity checks, timings and one line per page. */
import type { EditKind, PageResult } from './run';

export interface RunInfo {
  seed: number;
  pages: number;
  maxBlocks: number;
  totalMs: number;
  /** Where the run happened, for reading the timings. */
  machine: string;
}

const WIDTHS = 2560 - 320 + 1;
const EDIT_KINDS: readonly EditKind[] = ['insert', 'delete', 'update', 'move', 'splice'];

function quantile(values: readonly number[], q: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
}

const ms = (value: number) => (value >= 1000 ? `${(value / 1000).toFixed(2)} s` : `${value.toFixed(1)} ms`);
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

function timingRow(label: string, values: readonly number[]): string {
  return `| ${label} | ${values.length} | ${ms(quantile(values, 0.5))} | ${ms(quantile(values, 0.95))} | ${ms(Math.max(0, ...values))} |`;
}

export function violationTotals(results: readonly PageResult[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const result of results) {
    for (const [code, count] of Object.entries(result.violations)) totals[code] = (totals[code] ?? 0) + count;
  }
  return totals;
}

function summary(results: readonly PageResult[], info: RunInfo): string[] {
  const blocks = results.map((r) => r.blocks);
  const violations = sum(Object.values(violationTotals(results)));
  const identity = sum(results.map((r) => r.identityFailures.length));
  const full = sum(results.map((r) => r.fullSolveFailures.length));
  const edits = (kind: EditKind) => sum(results.map((r) => r.edits[kind]));
  return [
    `| Pages | ${results.length} |`,
    `| Blocks | ${sum(blocks)} in all; ${Math.min(...blocks)} to ${Math.max(...blocks)} per page; ${blocks.filter((b) => b >= 950).length} pages with 950 or more, ${blocks.filter((b) => b === info.maxBlocks).length} with exactly ${info.maxBlocks} |`,
    `| Kinds | ${sum(results.map((r) => r.headings))} headings, ${sum(results.map((r) => r.images))} images, ${sum(results.map((r) => r.composites))} composites; ${results.filter((r) => r.headings === 0).length} pages without headings |`,
    `| Heuristics | ${[...new Set(results.map((r) => r.heuristic))].sort().join(', ')} |`,
    `| Densities | ${[...new Set(results.map((r) => r.density))].sort().join(', ')}; ${new Set(results.map((r) => `${r.heuristic}/${r.density}`)).size} heuristic x density pairs; ${results.filter((r) => r.spacing !== '').length} pages with spacing offsets; ${results.filter((r) => r.fonts !== '').length} pages with fonts (SPEC 2.7) |`,
    `| Widths checked | ${WIDTHS} per page (320 to 2560 px, every integer, with the device table's image cap), ${WIDTHS * results.length} in all |`,
    `| Row instances | ${sum(results.map((r) => r.instances))} in all; largest layout ${(Math.max(...results.map((r) => r.bytes)) / 1e6).toFixed(2)} MB |`,
    `| Edits | ${sum(results.map((r) => r.editMs.length))} in all: ${EDIT_KINDS.map((kind) => `${edits(kind)} ${kind}s`).join(', ')} (undos included; a move counts once) |`,
    `| Form states | ${sum(results.map((r) => r.formStates))} beyond all shown, each form's states with the page's other forms all shown (SPEC 2.5, Forms); ${results.filter((r) => !r.formStatesExact).length} pages with a form past the state bound |`,
    `| **Violations** | **${violations}** |`,
    `| **Edit-and-undo identity failures** | **${identity}** of ${sum(results.map((r) => r.identityChecks))} |`,
    `| **Edits unequal to a full solve** | **${full}** of ${sum(results.map((r) => r.fullSolveChecks))} |`,
    `| Run time | ${ms(info.totalMs)} |`,
  ];
}

function pageLines(results: readonly PageResult[]): string[] {
  return results.map((r) => {
    const bad = sum(Object.values(r.violations)) + r.identityFailures.length + r.fullSolveFailures.length;
    return `| ${r.index} | ${r.blocks} | ${r.headings} | ${r.images} | ${r.composites} | ${r.heuristic} | ${r.density}${r.spacing === '' ? '' : ` (${r.spacing})`}${r.fonts === '' ? '' : `; ${r.fonts}`} | ${r.instances} | ${(r.bytes / 1e3).toFixed(0)} | ${ms(r.solveMs)} | ${ms(r.verifyMs)} | ${ms(quantile(r.editMs, 0.5))} | ${bad} |`;
  });
}

export function formatReport(results: readonly PageResult[], info: RunInfo): string {
  const totals = violationTotals(results);
  const failures = results.flatMap((r) => [...r.identityFailures, ...r.fullSolveFailures].map((what) => `- page ${r.index}: ${what}`));
  return [
    `# Layout fuzz report`, '',
    `\`yarn layout:fuzz --seed ${info.seed} --pages ${info.pages} --max-blocks ${info.maxBlocks}\` on ${info.machine}.`,
    'Each page is solved, checked by `@layout-synth/layout-verify` at every width, then edited (edit blocks carry',
    '`beside` and `span` hints 30% of the time): three edits each followed by their undo (insert and delete, or on',
    'a full page delete and re-insert, and an update and its restore), each compared byte for byte with the',
    'original layout; a move and a splice, compared with a full solve, then the splice undone (compared with the',
    'moved layout) and the move undone (compared with the original); and one update compared with a full solve.',
    'Each form with conditions is then laid out in each of its visibility states as an update, the page checked',
    'again at every width, and the form restored, compared byte for byte with the original layout.', '',
    '| | |', '|---|---|', ...summary(results, info), '',
    '## Violations by kind', '',
    Object.keys(totals).length === 0 ? 'None.' : Object.entries(totals).map(([code, count]) => `- \`${code}\`: ${count}`).join('\n'), '',
    '## Failed edits', '', failures.length === 0 ? 'None.' : failures.join('\n'), '',
    '## Timings', '', '| | Count | Median | p95 | Max |', '|---|---|---|---|---|',
    timingRow('Full solve', results.map((r) => r.solveMs)),
    timingRow('Verify (2,241 widths)', results.map((r) => r.verifyMs)),
    timingRow('Single edit', results.flatMap((r) => r.editMs)), '',
    '## Pages', '',
    '| Page | Blocks | Headings | Images | Composites | Heuristic | Density | Instances | KB | Solve | Verify | Edit (median) | Failures |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|', ...pageLines(results), '',
  ].join('\n');
}
