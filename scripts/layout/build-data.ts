/** Writes the shared layout data in docs/layout/data: presets.json, font-metrics.json and the bundled fonts. */
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { buildPresets } from './presets';
import { readWoffMetrics } from './woff-metrics';

const root = resolve(import.meta.dirname, '../..');
const dataDir = join(root, 'docs/layout/data');

function supportedCodePoints(): number[] {
  const points: number[] = [];
  for (let cp = 0x20; cp <= 0x7e; cp++) points.push(cp);
  for (let cp = 0xa1; cp <= 0xff; cp++) if (cp !== 0xad) points.push(cp);
  return points;
}

function writeJson(name: string, value: unknown): void {
  writeFileSync(join(dataDir, name), JSON.stringify(value, null, 2) + '\n');
}

/** The bundled fonts (SPEC 4.1): id, family, and the licence file name in fonts/; Inter's keeps its old name. */
const FONTS = [
  { id: 'inter', family: 'Inter', licence: 'OFL.txt' },
  { id: 'dm-serif-display', family: 'DM Serif Display', licence: 'OFL-dm-serif-display.txt' },
  { id: 'lora', family: 'Lora', licence: 'OFL-lora.txt' },
  { id: 'space-grotesk', family: 'Space Grotesk', licence: 'OFL-space-grotesk.txt' },
  { id: 'fraunces', family: 'Fraunces', licence: 'OFL-fraunces.txt' },
  { id: 'dm-sans', family: 'DM Sans', licence: 'OFL-dm-sans.txt' },
] as const;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

function readFont(font: (typeof FONTS)[number]) {
  const require = createRequire(join(root, 'package.json'));
  const pkgDir = dirname(require.resolve(`@fontsource/${font.id}/package.json`));
  const pkg: { version: string } = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
  const file = `${font.id}-latin-400-normal.woff`;
  const fontPath = join(pkgDir, 'files', file);
  copyFileSync(fontPath, join(dataDir, 'fonts', file));
  copyFileSync(join(pkgDir, 'LICENSE'), join(dataDir, 'fonts', font.licence));
  const metrics = readWoffMetrics(readFileSync(fontPath));
  const raw = new Map<number, number>();
  for (const cp of supportedCodePoints()) {
    const advance = metrics.advanceOf(cp);
    if (advance === undefined) throw new Error(`${font.family} has no glyph for U+${cp.toString(16)}`);
    raw.set(cp, advance);
  }
  return { font, file, source: `@fontsource/${font.id}@${pkg.version} files/${file}`, fontUnitsPerEm: metrics.unitsPerEm, raw };
}

/** Every font's advances in one common unit per em, the least common multiple of their own (SPEC 4.1). */
function writeFontMetrics(): void {
  const read = FONTS.map(readFont);
  const unitsPerEm = read.reduce((l, f) => (l * f.fontUnitsPerEm) / gcd(l, f.fontUnitsPerEm), 1);
  const fonts = read.map(({ font, file, source, fontUnitsPerEm, raw }) => {
    const scale = unitsPerEm / fontUnitsPerEm;
    const advances: Record<string, number> = {};
    for (const [cp, advance] of raw) advances[String(cp)] = advance * scale;
    return { id: font.id, family: font.family, weight: 400, file: `fonts/${file}`, source, license: `OFL-1.1 (fonts/${font.licence})`, fontUnitsPerEm, advances };
  });
  writeJson('font-metrics.json', { format: 'layout-font-metrics/2', unitsPerEm, default: 'inter', fonts });
}

writeJson('presets.json', buildPresets());
writeFontMetrics();
console.log('layout data: presets.json, font-metrics.json, fonts/');
