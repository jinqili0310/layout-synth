/**
 * Writes the inputs of e2e/layout-02-search.cjs: the mixed sample page solved at one width by the
 * minimum-cost row search (layoutAt), for several widths and heuristics, as page.json and layout.json,
 * plus cases.json listing them with the row count, the widest row and whether a second solve was
 * byte-identical, and the typed errors for inputs the solver must refuse.
 *
 *   tsx scripts/layout/e2e/solve-cases.ts <out-dir>
 *
 * It uses the solver only; the e2e script checks the output with the verifier's CLI.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LayoutError, layoutAt, serializeLayout } from '@storefront/layout';
import { samplePage, type HeuristicKey } from './sample-page.ts';

export interface SolveCase {
  slug: string;
  heuristic: HeuristicKey;
  width: number;
  blocks: number;
  rows: number;
  widestRow: number;
  deterministic: boolean;
}

/** Phone, tablet and desktop for the golden ratio and a modular scale, plus a second modular scale. */
const RUNS: [HeuristicKey, number][] = [
  ['golden', 375], ['golden', 768], ['golden', 1440],
  ['major-third', 375], ['major-third', 768], ['major-third', 1440],
  ['perfect-fifth', 1440],
];

function solveCase(dir: string, heuristic: HeuristicKey, width: number): SolveCase {
  const page = samplePage(heuristic);
  const bytes = serializeLayout(layoutAt(page, width));
  const again = serializeLayout(layoutAt(page, width));
  const slug = `${heuristic}-${width}`;
  mkdirSync(join(dir, slug), { recursive: true });
  writeFileSync(join(dir, slug, 'page.json'), JSON.stringify(page));
  writeFileSync(join(dir, slug, 'layout.json'), bytes);
  const [piece] = (JSON.parse(bytes) as { pieces: { rows: { boxes: unknown[] }[] }[] }).pieces;
  const rows = piece?.rows ?? [];
  return {
    slug, heuristic, width, blocks: page.blocks.length, rows: rows.length,
    widestRow: Math.max(...rows.map((r) => r.boxes.length)), deterministic: bytes === again,
  };
}

export interface Refusal {
  name: string;
  code: string;
  issues: string[];
}

function refusal(name: string, page: unknown, width: number): Refusal {
  try {
    layoutAt(page, width);
    return { name, code: 'none', issues: [] };
  } catch (e) {
    if (!(e instanceof LayoutError)) throw e;
    return { name, code: e.code, issues: e.issues.map((i) => `${i.block ?? '-'} ${i.rule}`) };
  }
}

/** Inputs the solver must refuse with a typed error instead of laying out. */
function refusals(): Refusal[] {
  const page = samplePage('golden');
  const twice = { ...page, blocks: [...page.blocks, page.blocks[1]] };
  return [
    refusal('a width below 320 px', page, 319),
    refusal('a width above 2560 px', page, 2561),
    refusal('a page with a duplicate block id', twice, 1024),
  ];
}

function main(): void {
  const dir = process.argv[2];
  if (!dir) throw new Error('usage: solve-cases.ts <out-dir>');
  const cases = RUNS.map(([heuristic, width]) => solveCase(dir, heuristic, width));
  writeFileSync(join(dir, 'cases.json'), JSON.stringify({ cases, refusals: refusals() }, null, 2));
}

main();
