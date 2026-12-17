import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkPackage, checkSource } from '../scripts/check-independence';

const here = fileURLToPath(import.meta.url);
const reasons = (source: string) => checkSource(here, source).map((p) => p.reason);

// Built at run time so that this file does not itself contain the imports it tests.
const SOLVER = ['@layout-synth', 'layout'].join('/');
const SOLVER_DIR = ['..', '..', 'layout'].join('/');
const SOLVER_PATH = ['packages', 'layout', 'src', 'solve.ts'].join('/');
const IMPORT = ['imp', 'ort'].join('');
const REQUIRE = ['req', 'uire'].join('');
const q = (specifier: string) => `'${specifier}'`;

describe('verifier independence check', () => {
  it('passes on this package as it stands', () => {
    expect(checkPackage()).toEqual([]);
  });

  it.each([
    [`import { solve } from ${q(SOLVER)};`, 'imports the solver package'],
    [`import type { Layout } from ${q(`${SOLVER}/src/types.generated`)};`, 'imports the solver package'],
    [`export * from ${q(`${SOLVER_DIR}/src/index`)};`, 'resolves into the solver package'],
    [`const m = await ${IMPORT}(${q(`${SOLVER_DIR}/src/solve.ts`)});`, 'resolves into the solver package'],
    [`import x from ${q('lodash')};`, "package lodash is not on the verifier's allowlist"],
    [`import x from ${q('/abs/solver.ts')};`, 'absolute import paths are not allowed'],
    [`const path = '${SOLVER_PATH}';`, 'names a path into the solver package'],
  ])('rejects %s', (source, reason) => {
    expect(reasons(source)).toContain(reason);
  });

  describe('rejects each known bypass', () => {
    it.each([
      ['the workspace symlink in node_modules', `import { solve } from ${q(`../../../node_modules/${SOLVER}/src/index.ts`)};`, 'resolves into the solver package'],
      ['a differently cased path on a case-insensitive disk', `import { solve } from ${q('../../Layout/src/index.ts')};`, 'resolves into the solver package'],
      ['a template-literal dynamic import', `const m = await ${IMPORT}(\`${SOLVER_DIR}/src/\${name}\`);`, 'dynamic imports must name a string literal'],
      ['a computed dynamic import', `const m = await ${IMPORT}(dir + '/src/solve.ts');`, 'dynamic imports must name a string literal'],
      ['createRequire', `const m = ${['create', 'Require'].join('')}(import.meta.url)('x');`, 'createRequire and getBuiltinModule are not allowed'],
      ['node:module', `import { createRequire as make } from ${q(['node', 'module'].join(':'))};`, 'node:module can load any file'],
      ['a computed require', `const m = ${REQUIRE}(dir);`, 'require must name a string literal'],
      ['a triple-slash reference path', `/// <reference path="${SOLVER_DIR}/src/types.ts" />`, 'triple-slash reference directives are not allowed'],
    ])('%s', (_name, source, reason) => {
      expect(reasons(source)).toContain(reason);
    });
  });

  it.each([
    "import { readFileSync } from 'node:fs';",
    "import Ajv from 'ajv';",
    "import data from '../../../docs/layout/data/presets.json';",
    "const own = 'packages/layout-verify/src/cli.ts';",
    `import { verify } from '../src/verify';\nconst url = new URL('./fixtures/page.json', import.meta.url);\nconst m = await ${IMPORT}('../src/cli');`,
  ])('allows %s', (source) => {
    expect(reasons(source)).toEqual([]);
  });
});
