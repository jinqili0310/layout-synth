import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const SPECIFIER = /\bfrom\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]|\brequire\s*\(\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]/gm;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? sourceFiles(join(dir, entry.name)) : entry.name.endsWith('.ts') ? [join(dir, entry.name)] : []);
}

describe('solver independence (SPEC 9)', () => {
  it('solver source imports nothing from the verifier', () => {
    const offending = sourceFiles(SRC).flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(SPECIFIER)]
        .map((m) => m[1] ?? m[2] ?? m[3] ?? m[4] ?? '')
        .filter((spec) => spec.includes('layout-verify'))
        .map((spec) => `${file}: ${spec}`));
    expect(offending).toEqual([]);
  });

  it('solver source imports only node built-ins, its own files and the contract data', () => {
    const allowed = (spec: string) => spec.startsWith('./') || spec.startsWith('node:') || spec.startsWith('../../../docs/layout/data/');
    const offending = sourceFiles(SRC).flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(SPECIFIER)]
        .map((m) => m[1] ?? m[2] ?? m[3] ?? m[4] ?? '')
        .filter((spec) => !allowed(spec))
        .map((spec) => `${file}: ${spec}`));
    expect(offending).toEqual([]);
  });
});
