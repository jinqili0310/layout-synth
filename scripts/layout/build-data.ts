/** Writes the shared layout data in docs/layout/data: presets.json, font-metrics.json and the bundled font. */
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { buildPresets } from './presets';
import { readWoffMetrics } from './woff-metrics';

const root = resolve(import.meta.dirname, '../..');
const dataDir = join(root, 'docs/layout/data');
const FONT_FILE = 'inter-latin-400-normal.woff';

function supportedCodePoints(): number[] {
  const points: number[] = [];
  for (let cp = 0x20; cp <= 0x7e; cp++) points.push(cp);
  for (let cp = 0xa1; cp <= 0xff; cp++) if (cp !== 0xad) points.push(cp);
  return points;
}

function writeJson(name: string, value: unknown): void {
  writeFileSync(join(dataDir, name), JSON.stringify(value, null, 2) + '\n');
}

function writeFontMetrics(): void {
  const require = createRequire(join(root, 'uif/themes/package.json'));
  const pkgDir = dirname(require.resolve('@fontsource/inter/package.json'));
  const pkg: { version: string } = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
  const fontPath = join(pkgDir, 'files', FONT_FILE);
  const metrics = readWoffMetrics(readFileSync(fontPath));
  const advances: Record<string, number> = {};
  for (const cp of supportedCodePoints()) {
    const advance = metrics.advanceOf(cp);
    if (advance === undefined) throw new Error(`font has no glyph for U+${cp.toString(16)}`);
    advances[String(cp)] = advance;
  }
  copyFileSync(fontPath, join(dataDir, 'fonts', FONT_FILE));
  copyFileSync(join(pkgDir, 'LICENSE'), join(dataDir, 'fonts', 'OFL.txt'));
  writeJson('font-metrics.json', {
    format: 'layout-font-metrics/1',
    family: 'Inter',
    weight: 400,
    file: `fonts/${FONT_FILE}`,
    source: `@fontsource/inter@${pkg.version} files/${FONT_FILE}`,
    license: 'OFL-1.1 (fonts/OFL.txt)',
    unitsPerEm: metrics.unitsPerEm,
    advances,
  });
}

writeJson('presets.json', buildPresets());
writeFontMetrics();
console.log('layout data: presets.json, font-metrics.json, fonts/');
