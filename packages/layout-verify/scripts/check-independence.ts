/**
 * Fails when the verifier depends on the solver (docs/layout/SPEC.md section 9). It scans every source file
 * of this package for module specifiers and rejects anything that could reach the solver: its package name
 * (in any specifier), relative paths whose real path lies in its directory (through symlinks, compared
 * case-insensitively), absolute paths, any text naming its directory, any bare package outside a short
 * allowlist, node:module, dynamic imports and requires of anything but a string literal, calls that build a
 * require function, and triple-slash reference directives. It also rejects dependencies on the solver in package.json.
 */
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isEntryPoint } from '../src/entry';

const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SCANNED = ['src', 'test', 'scripts'];
const ALLOWED_BARE = new Set(['ajv', 'vitest']);
const SPECIFIER = /\b(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]|\brequire(?:\.resolve)?\s*\(\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]/gm;
const SOLVER_PATH = /packages[\\/]+layout(?![-\w])/i;
const SOLVER_NAME = /@layout-synth[\\/]+layout(?![-\w])/i;

/** Constructs that load a module without a specifier this script can resolve. */
const LOADERS: [RegExp, string][] = [
  [/\bimport\s*\(\s*(?!['"][^'"]*['"]\s*[,)])/, 'dynamic imports must name a string literal'],
  [/\brequire(?:\.resolve)?\s*\(\s*(?!['"][^'"]*['"]\s*\))/, 'require must name a string literal'],
  [/\b(?:createRequire|getBuiltinModule)\s*\(/, 'createRequire and getBuiltinModule are not allowed'],
  [/^\s*\/\/\/\s*<reference\b/, 'triple-slash reference directives are not allowed'],
];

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

/** The real path of `path`: symlinks resolved in its longest existing prefix, the rest kept as written. */
function realPath(path: string): string {
  const rest: string[] = [];
  let head = path;
  while (!existsSync(head)) {
    const parent = dirname(head);
    if (parent === head) return path;
    rest.unshift(basename(head));
    head = parent;
  }
  return join(realpathSync.native(head), ...rest);
}

const SOLVER_ROOT = realPath(resolve(PACKAGE_ROOT, '..', 'layout')).toLowerCase();

/** True when `path` is the solver's directory or inside it, ignoring case (macOS disks are case-insensitive). */
function inSolver(path: string): boolean {
  const target = realPath(path).toLowerCase();
  return target === SOLVER_ROOT || target.startsWith(SOLVER_ROOT + sep);
}

/** Why a specifier imported from `file` is forbidden; empty when it is allowed. */
export function forbidden(file: string, specifier: string): string[] {
  const reasons: string[] = [];
  if (specifier.startsWith('.') && inSolver(resolve(dirname(file), specifier))) reasons.push('resolves into the solver package');
  if (SOLVER_NAME.test(specifier)) reasons.push('imports the solver package');
  if (specifier === 'node:module') return [...reasons, 'node:module can load any file'];
  if (specifier.startsWith('node:') || specifier.startsWith('.')) return reasons;
  if (specifier.startsWith('/') || /^[A-Za-z]:/.test(specifier)) return [...reasons, 'absolute import paths are not allowed'];
  if (reasons.length === 0 && !ALLOWED_BARE.has(bareName(specifier))) reasons.push(`package ${bareName(specifier)} is not on the verifier's allowlist`);
  return reasons;
}

export function checkSource(file: string, source: string): Problem[] {
  const problems: Problem[] = specifiersIn(source).flatMap((specifier) => forbidden(file, specifier).map((reason) => ({ file, specifier, reason })));
  for (const line of source.split('\n')) {
    if (SOLVER_PATH.test(line)) problems.push({ file, specifier: line.trim(), reason: 'names a path into the solver package' });
    for (const [pattern, reason] of LOADERS) if (pattern.test(line)) problems.push({ file, specifier: line.trim(), reason });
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
    return Object.keys(deps).filter((name) => SOLVER_NAME.test(name)).map((name) => ({ file: 'package.json', specifier: name, reason: `${field} lists the solver` }));
  });
}

export function checkPackage(): Problem[] {
  const files = SCANNED.flatMap((dir) => sourceFiles(join(PACKAGE_ROOT, dir)));
  return [...manifestProblems(), ...files.flatMap((file) => checkSource(file, readFileSync(file, 'utf8')))];
}

if (isEntryPoint(import.meta.url)) {
  const problems = checkPackage();
  for (const p of problems) console.error(`${relative(PACKAGE_ROOT, p.file)}: ${p.specifier}: ${p.reason}`);
  if (problems.length > 0) {
    console.error('layout-verify must not depend on the solver (docs/layout/SPEC.md section 9).');
    process.exitCode = 1;
  } else {
    console.log('layout-verify independence check: ok');
  }
}
