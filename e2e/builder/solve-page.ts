/**
 * Solves a page with the layout package, for the builder e2e scripts: reads `{ heuristic, blocks }` from the file
 * named by the first argument and prints the layout/2 JSON (serializeLayout).
 *
 *   tsx e2e/builder/solve-page.ts page.json
 */
import { readFileSync } from 'node:fs';
import { serializeLayout, solve } from '@layout-synth/layout';

const input = JSON.parse(readFileSync(process.argv[2] ?? '', 'utf8')) as { heuristic: unknown; blocks: unknown };
process.stdout.write(serializeLayout(solve({ format: 'layout-page/1', heuristic: input.heuristic, blocks: input.blocks })));
