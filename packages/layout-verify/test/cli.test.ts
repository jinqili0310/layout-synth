import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { runCli } from '../src/cli';
import { loadBase, rowAt } from './helpers';

const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));

function run(args: string[]): { code: number; out: string; err: string } {
  let out = '';
  let err = '';
  const code = runCli(args, { out: (t) => { out += t; }, err: (t) => { err += t; } });
  return { code, out, err };
}

describe('layout-verify CLI', () => {
  it('exits 0 for a passing layout', () => {
    expect(run([fixture('page.json'), fixture('layout.json')])).toEqual({ code: 0, out: 'ok: no violations\n', err: '' });
  });

  it('exits 1 and prints a JSON report for a failing layout', () => {
    const { layout } = loadBase();
    rowAt(layout, 0, 1).height = [[320, 16]];
    const dir = mkdtempSync(join(tmpdir(), 'layout-verify-'));
    writeFileSync(join(dir, 'layout.json'), JSON.stringify(layout));
    const result = run([fixture('page.json'), join(dir, 'layout.json'), '--json']);
    expect(result.code).toBe(1);
    expect(JSON.parse(result.out)).toMatchObject({ ok: false, counts: { 'clip.text': 1 } });
  });

  it('exits 2 on a missing file or bad arguments', () => {
    expect(run([fixture('page.json'), fixture('missing.json')]).code).toBe(2);
    expect(run([fixture('page.json')]).code).toBe(2);
    expect(run([fixture('page.json'), fixture('layout.json'), '--max', 'x']).code).toBe(2);
  });
});
