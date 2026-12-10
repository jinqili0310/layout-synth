/** The CLI and the independence check run when started through a symlink in a directory with a space and non-ASCII. */
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const scratch = join(root, '.entry test é');

function runLinked(target: string, args: string[] = []): { status: number | null; stdout: string } {
  const link = join(scratch, `${target.replaceAll('/', '-')}`);
  symlinkSync(join(root, target), link);
  const result = spawnSync(process.execPath, ['--import', 'tsx', link, ...args], { cwd: root, encoding: 'utf8' });
  return { status: result.status, stdout: result.stdout };
}

describe('entry points', () => {
  rmSync(scratch, { recursive: true, force: true });
  mkdirSync(scratch);
  afterAll(() => rmSync(scratch, { recursive: true, force: true }));

  it('runs the CLI', () => {
    const fixture = (name: string) => join(root, 'test', 'fixtures', name);
    expect(runLinked('src/cli.ts', [fixture('page.json'), fixture('layout.json')])).toEqual({ status: 0, stdout: 'ok: no violations\n' });
  }, 20000);

  it('runs the independence check', () => {
    expect(runLinked('scripts/check-independence.ts')).toEqual({ status: 0, stdout: 'layout-verify independence check: ok\n' });
  }, 20000);
});
