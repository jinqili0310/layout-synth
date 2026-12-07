/**
 * Fails when the verifier depends on the solver (docs/layout/SPEC.md section 9). It scans every source file
 * of this package for module specifiers and rejects anything that could reach the solver: its package
 * (any subpath), relative paths into its directory, absolute paths, any text naming its directory, and any
 * bare package outside a short allowlist. It also rejects dependencies on the solver in package.json.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOLVER_ROOT = resolve(PACKAGE_ROOT, '..', 'layout') + sep;
const SCANNED = ['src', 'test', 'scripts'];
const ALLOWED_BARE = new Set(['ajv', 'vitest']);
const SPECIFIER = /\b(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]|\brequire\s*\(\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]/gm;
const SOLVER_PATH = /packages[\\/]+layout(?![-\w])/;

export interface Problem {
  file: string;
  specifier: string;
  reason: string;
}

export function specifiersIn(source: string): string[] {
  return [...source.matchAll(SPECIFIER)].map((m) => m[1] ?? m[2] ?? m[3] ?? m[4] ?? '').filter(Boolean);
}

function bareName(specifier: string): string {
  const parts = specifier.split('/');
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : (parts[0] ?? specifier);
}

/** Why a specifier imported from `file` is forbidden, or undefined when it is allowed. */
export function forbidden(file: string, specifier: string): string | undefined {
  if (specifier.startsWith('node:')) return undefined;
  if (specifier.startsWith('.')) {
    const target = resolve(dirname(file), specifier);
    return target.startsWith(SOLVER_ROOT) || target === SOLVER_ROOT.slice(0, -1) ? 'resolves into the solver package' : undefined;
  }
  if (specifier.startsWith('/') || /^[A-Za-z]:/.test(specifier)) return 'absolute import paths are not allowed';
  if (bareName(specifier) === '@layout-synth/layout') return 'imports the solver package';
  if (!ALLOWED_BARE.has(bareName(specifier))) return `package ${bareName(specifier)} is not on the verifier's allowlist`;
  return undefined;
}

export function checkSource(file: string, source: string): Problem[] {
  const problems: Problem[] = specifiersIn(source).flatMap((specifier) => {
    const reason = forbidden(file, specifier);
    return reason === undefined ? [] : [{ file, specifier, reason }];
  });
  for (const line of source.split('\n')) {
    if (SOLVER_PATH.test(line)) problems.push({ file, specifier: line.trim(), reason: 'names a path into the solver package' });
  }
  return problems;
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(?:[cm]?[jt]sx?)$/.test(name) ? [path] : [];
  });
}

function manifestProblems(): Problem[] {
  const manifest: unknown = JSON.parse(readFileSync(join(PACKAGE_ROOT, 'package.json'), 'utf8'));
  if (typeof manifest !== 'object' || manifest === null) return [];
  const fields = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];
  return fields.flatMap((field) => {
    const deps: unknown = Reflect.get(manifest, field);
    if (typeof deps !== 'object' || deps === null) return [];
    return Object.keys(deps).filter((name) => name === '@layout-synth/layout').map((name) => ({ file: 'package.json', specifier: name, reason: `${field} lists the solver` }));
  });
}

export function checkPackage(): Problem[] {
  const files = SCANNED.flatMap((dir) => sourceFiles(join(PACKAGE_ROOT, dir)));
  return [...manifestProblems(), ...files.flatMap((file) => checkSource(file, readFileSync(file, 'utf8')))];
}

if (import.meta.url === `file://${process.argv[1] ?? ''}`) {
  const problems = checkPackage();
  for (const p of problems) console.error(`${relative(PACKAGE_ROOT, p.file)}: ${p.specifier}: ${p.reason}`);
  if (problems.length > 0) {
    console.error('layout-verify must not depend on the solver (docs/layout/SPEC.md section 9).');
    process.exitCode = 1;
  } else {
    console.log('layout-verify independence check: ok');
  }
}
