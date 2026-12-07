import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkPackage, checkSource } from '../scripts/check-independence';

const here = fileURLToPath(import.meta.url);
const reasons = (source: string) => checkSource(here, source).map((p) => p.reason);

// Built at run time so that this file does not itself contain the imports it tests.
const SOLVER = ['@layout-synth', 'layout'].join('/');
const SOLVER_DIR = ['..', '..', 'layout'].join('/');
const SOLVER_PATH = ['packages', 'layout', 'src', 'solve.ts'].join('/');
const q = (specifier: string) => `'${specifier}'`;

describe('verifier independence check', () => {
  it('passes on this package as it stands', () => {
    expect(checkPackage()).toEqual([]);
  });

  it.each([
    [`import { solve } from ${q(SOLVER)};`, 'imports the solver package'],
    [`import type { Layout } from ${q(`${SOLVER}/src/types.generated`)};`, 'imports the solver package'],
    [`export * from ${q(`${SOLVER_DIR}/src/index`)};`, 'resolves into the solver package'],
    [`const m = await import(${q(`${SOLVER_DIR}/src/solve.ts`)});`, 'resolves into the solver package'],
    [`import x from ${q('lodash')};`, "package lodash is not on the verifier's allowlist"],
    [`import x from ${q('/abs/solver.ts')};`, 'absolute import paths are not allowed'],
    [`const path = '${SOLVER_PATH}';`, 'names a path into the solver package'],
  ])('rejects %s', (source, reason) => {
    expect(reasons(source)).toContain(reason);
  });

  it.each([
    "import { readFileSync } from 'node:fs';",
    "import Ajv from 'ajv';",
    "import data from '../../../docs/layout/data/presets.json';",
    "const own = 'packages/layout-verify/src/cli.ts';",
  ])('allows %s', (source) => {
    expect(reasons(source)).toEqual([]);
  });
});
