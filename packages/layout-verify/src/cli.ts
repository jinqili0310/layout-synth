/**
 * layout-verify <page.json> <layout.json> [--json] [--max N]
 * Exit 0: no violations. 1: violations. 2: usage, read or parse error.
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { DEFAULT_MAX_VIOLATIONS, formatReport } from './report';
import { verify } from './verify';

export const USAGE = 'usage: layout-verify <page.json> <layout.json> [--json] [--max N]\n';

export class CliError extends Error {
  readonly code = 'layout-verify.usage';
}

interface CliArgs {
  pagePath: string;
  layoutPath: string;
  json: boolean;
  max: number;
}

export function parseArgs(argv: string[]): CliArgs {
  const files: string[] = [];
  let json = false;
  let max = DEFAULT_MAX_VIOLATIONS;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? '';
    if (arg === '--json') json = true;
    else if (arg === '--max') {
      max = Number(argv[++i]);
      if (!Number.isInteger(max) || max < 0) throw new CliError('--max needs a whole number');
    } else if (arg.startsWith('--')) throw new CliError(`unknown option ${arg}`);
    else files.push(arg);
  }
  const [pagePath, layoutPath] = files;
  if (files.length !== 2 || pagePath === undefined || layoutPath === undefined) throw new CliError('expected two files');
  return { pagePath, layoutPath, json, max };
}

function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new CliError(`cannot read ${path}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export interface CliIo {
  out: (text: string) => void;
  err: (text: string) => void;
}

export function runCli(argv: string[], io: CliIo): number {
  try {
    const args = parseArgs(argv);
    const report = verify(readJson(args.pagePath), readJson(args.layoutPath), { maxViolations: args.max });
    io.out(args.json ? `${JSON.stringify(report, null, 2)}\n` : formatReport(report));
    return report.ok ? 0 : 1;
  } catch (error) {
    if (!(error instanceof CliError)) throw error;
    io.err(`layout-verify: ${error.message}\n${USAGE}`);
    return 2;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = runCli(process.argv.slice(2), {
    out: (text) => process.stdout.write(text),
    err: (text) => process.stderr.write(text),
  });
}
