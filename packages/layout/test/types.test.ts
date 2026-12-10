import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { GENERATED_FILE, generateTypes } from '../scripts/gen-types';

describe('generated types', () => {
  it('match the schemas in docs/layout/schema (run `yarn workspace @layout-synth/layout gen:types`)', async () => {
    expect(readFileSync(GENERATED_FILE, 'utf8')).toBe(await generateTypes());
  });

  it('are written when the script is started through a symlink in a directory with a space and non-ASCII', () => {
    const scratch = mkdtempSync(join(tmpdir(), 'gen types é '));
    try {
      const link = join(scratch, 'gen-types.ts');
      symlinkSync(fileURLToPath(new URL('../scripts/gen-types.ts', import.meta.url)), link);
      const run = spawnSync(process.execPath, ['--import', 'tsx', link], { encoding: 'utf8' });
      expect({ status: run.status, stdout: run.stdout }).toEqual({ status: 0, stdout: `wrote ${fileURLToPath(GENERATED_FILE)}\n` });
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  }, 20000);
});
