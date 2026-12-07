/** Collects violations, merges consecutive widths and builds the report (SPEC 9, report.schema.json). */
import { VIOLATION_CODES, type Report, type Violation, type ViolationCode } from './types';

export const DEFAULT_MAX_VIOLATIONS = 1000;

/**
 * Merges violations with the same code and block over consecutive widths. Widths must be added in
 * increasing order; the details of a run are those of its first width.
 */
export class Collector {
  private readonly runs: Violation[] = [];
  private readonly open = new Map<string, Violation>();

  add(code: ViolationCode, block: string | undefined, w: number, details: string): void {
    const key = `${code}\u0000${block ?? ''}`;
    const run = this.open.get(key);
    if (run && run.to >= w - 1) {
      if (run.to < w) run.to = w;
      return;
    }
    const next: Violation = { code, ...(block === undefined ? {} : { block }), from: w, to: w, details };
    this.runs.push(next);
    this.open.set(key, next);
  }

  addRange(violation: Violation): void {
    this.runs.push(violation);
  }

  violations(): Violation[] {
    return this.runs;
  }
}

const ORDER = new Map<ViolationCode, number>(VIOLATION_CODES.map((code, i) => [code, i]));

function compare(a: Violation, b: Violation): number {
  const byCode = (ORDER.get(a.code) ?? 0) - (ORDER.get(b.code) ?? 0);
  if (byCode !== 0) return byCode;
  if (a.from !== b.from) return a.from - b.from;
  const blockA = a.block ?? '';
  const blockB = b.block ?? '';
  return blockA < blockB ? -1 : blockA > blockB ? 1 : 0;
}

export function buildReport(violations: Violation[], max: number = DEFAULT_MAX_VIOLATIONS): Report {
  const sorted = [...violations].sort(compare);
  const counts: Partial<Record<ViolationCode, number>> = {};
  for (const v of sorted) counts[v.code] = (counts[v.code] ?? 0) + 1;
  return {
    format: 'layout-report/1',
    ok: sorted.length === 0,
    truncated: sorted.length > max,
    counts,
    violations: sorted.slice(0, max),
  };
}

export function formatReport(report: Report): string {
  if (report.ok) return 'ok: no violations\n';
  const lines = report.violations.map((v) => `${v.code}\t${v.block ?? '-'}\t${v.from}-${v.to}\t${v.details}`);
  const total = Object.values(report.counts).reduce((sum, n) => sum + (n ?? 0), 0);
  const tail = report.truncated ? `\n(${total - report.violations.length} more not shown)` : '';
  return `${lines.join('\n')}${tail}\n${total} violation(s)\n`;
}
