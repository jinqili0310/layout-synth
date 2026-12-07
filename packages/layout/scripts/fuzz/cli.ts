/**
 * yarn layout:fuzz [--seed N] [--pages N] [--max-blocks N] [--out file.md]
 * Runs the fuzz run (run.ts), prints the Markdown report and writes it to --out when given.
 * Exits 1 if the verifier found any violation or any edit check failed.
 */
import { writeFileSync } from 'node:fs';
import os from 'node:os';
import { formatReport, violationTotals } from './report';
import { runFuzz, type PageResult } from './run';

function option(args: readonly string[], name: string, fallback: number): number {
  const at = args.indexOf(`--${name}`);
  if (at < 0) return fallback;
  const value = Number(args[at + 1]);
  if (!Number.isInteger(value) || value < 0) throw new Error(`--${name} needs a whole number`);
  return value;
}

function progress(result: PageResult): void {
  const bad = Object.values(result.violations).reduce((a, b) => a + b, 0) + result.identityFailures.length + result.fullSolveFailures.length;
  process.stderr.write(`page ${result.index}: ${result.blocks} blocks, solve ${result.solveMs.toFixed(0)} ms, verify ${result.verifyMs.toFixed(0)} ms, failures ${bad}\n`);
}

function main(args: readonly string[]): number {
  const seed = option(args, 'seed', 1);
  const pages = option(args, 'pages', 100);
  const maxBlocks = option(args, 'max-blocks', 1000);
  const outAt = args.indexOf('--out');
  const out = outAt >= 0 ? args[outAt + 1] : undefined;
  const started = performance.now();
  const results = runFuzz({ seed, pages, maxBlocks, onPage: progress });
  const machine = `${os.cpus()[0]?.model ?? 'unknown CPU'}, Node ${process.version}`;
  const report = formatReport(results, { seed, pages, maxBlocks, totalMs: performance.now() - started, machine });
  process.stdout.write(report);
  if (out) writeFileSync(out, report);
  const failed = Object.keys(violationTotals(results)).length > 0 || results.some((r) => r.identityFailures.length + r.fullSolveFailures.length > 0);
  return failed ? 1 : 0;
}

process.exitCode = main(process.argv.slice(2));
