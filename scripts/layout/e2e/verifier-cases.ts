/**
 * Writes the inputs of e2e/layout-01-verifier.cjs: passing layouts (the hand-made fixture and the
 * all-alone construction of SPEC 8 for several pages) and every failing fixture of the verifier's tests,
 * each as page.json and layout.json, plus cases.json listing them with the expected outcome.
 *
 *   tsx scripts/layout/e2e/verifier-cases.ts <out-dir>
 *
 * It uses the verifier's own test fixtures only; it imports nothing from the solver.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { constructAlone } from '../../../packages/layout-verify/test/construct.ts';
import { VARIANTS } from '../../../packages/layout-verify/test/fixtures/variants.ts';
import { loadBase } from '../../../packages/layout-verify/test/helpers.ts';
import { randomPage } from '../../../packages/layout-verify/test/random-page.ts';
import type { Page } from '../../../packages/layout-verify/src/types.ts';
import { samplePage } from './sample-page.ts';

export interface Case {
  slug: string;
  name: string;
  expect: { code: string; block?: string; from: number } | 'ok';
}

function write(dir: string, slug: string, page: unknown, layout: unknown): void {
  mkdirSync(join(dir, slug), { recursive: true });
  writeFileSync(join(dir, slug, 'page.json'), JSON.stringify(page));
  writeFileSync(join(dir, slug, 'layout.json'), JSON.stringify(layout));
}

function passing(dir: string): Case[] {
  const pages: [string, string, Page][] = [
    ['construct-sample', 'the mixed sample page, every block alone in its row (SPEC 8)', samplePage('golden') as Page],
    ['construct-modular', 'the sample page under the perfect-fifth scale, built the same way', samplePage('perfect-fifth') as Page],
    ['construct-random', 'a seeded random page of 120 blocks, built the same way', randomPage(7, 120, 40, { kind: 'golden' })],
  ];
  const base = loadBase();
  write(dir, 'fixture', base.page, base.layout);
  for (const [slug, , page] of pages) write(dir, slug, page, constructAlone(page));
  return [
    { slug: 'fixture', name: 'the hand-made passing fixture', expect: 'ok' },
    ...pages.map(([slug, name]): Case => ({ slug, name, expect: 'ok' })),
  ];
}

/** One case per variant: fail-<code>, then fail-<code>-2, -3 ... when a code has several variants. */
function failing(dir: string): Case[] {
  const seen = new Map<string, number>();
  return VARIANTS.map((variant) => {
    const n = (seen.get(variant.expect.code) ?? 0) + 1;
    seen.set(variant.expect.code, n);
    const slug = `fail-${variant.expect.code.replace('.', '-')}${n > 1 ? `-${n}` : ''}`;
    const { page, layout } = variant.apply(loadBase());
    write(dir, slug, page, layout);
    return { slug, name: variant.name, expect: variant.expect };
  });
}

const out = process.argv[2];
if (!out) throw new Error('usage: verifier-cases.ts <out-dir>');
const cases = [...passing(out), ...failing(out)];
writeFileSync(join(out, 'cases.json'), JSON.stringify(cases, null, 2));
console.log(`${cases.length} cases written to ${out}`);
