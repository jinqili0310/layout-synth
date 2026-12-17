/**
 * Reads advance widths from a WOFF 1.0 font: the head, hhea, cmap and hmtx tables, plus the GSUB `rvrn` feature
 * (required variation alternates). Browsers always apply `rvrn`, and it cannot be turned off from CSS; in a static
 * instance cut from a variable font (Fraunces) it swaps some letters for alternates with other advances, so the
 * advance of a code point is the advance of the glyph `rvrn` leaves it as.
 */
import { inflateSync } from 'node:zlib';

export interface FontMetrics {
  unitsPerEm: number;
  advanceOf(codePoint: number): number | undefined;
}

function readTables(woff: Buffer): Map<string, Buffer> {
  if (woff.toString('latin1', 0, 4) !== 'wOFF') throw new Error('not a WOFF 1.0 file');
  const numTables = woff.readUInt16BE(12);
  const tables = new Map<string, Buffer>();
  for (let i = 0; i < numTables; i++) {
    const entry = 44 + i * 20;
    const tag = woff.toString('latin1', entry, entry + 4);
    const offset = woff.readUInt32BE(entry + 4);
    const compLength = woff.readUInt32BE(entry + 8);
    const origLength = woff.readUInt32BE(entry + 12);
    const raw = woff.subarray(offset, offset + compLength);
    tables.set(tag, compLength < origLength ? inflateSync(raw) : raw);
  }
  return tables;
}

function requireTable(tables: Map<string, Buffer>, tag: string): Buffer {
  const table = tables.get(tag);
  if (!table) throw new Error(`font has no ${tag} table`);
  return table;
}

/** cmap format 4 (BMP) lookup: segment search with idRangeOffset handling. */
function format4Lookup(sub: Buffer): (cp: number) => number {
  const segCount = sub.readUInt16BE(6) / 2;
  const ends = 14;
  const starts = ends + segCount * 2 + 2;
  const deltas = starts + segCount * 2;
  const rangeOffsets = deltas + segCount * 2;
  return (cp) => {
    for (let s = 0; s < segCount; s++) {
      if (cp > sub.readUInt16BE(ends + s * 2)) continue;
      const start = sub.readUInt16BE(starts + s * 2);
      if (cp < start) return 0;
      const delta = sub.readInt16BE(deltas + s * 2);
      const rangeOffset = sub.readUInt16BE(rangeOffsets + s * 2);
      if (rangeOffset === 0) return (cp + delta) & 0xffff;
      const glyph = sub.readUInt16BE(rangeOffsets + s * 2 + rangeOffset + (cp - start) * 2);
      return glyph === 0 ? 0 : (glyph + delta) & 0xffff;
    }
    return 0;
  };
}

function unicodeCmap(cmap: Buffer): (cp: number) => number {
  const count = cmap.readUInt16BE(2);
  for (let i = 0; i < count; i++) {
    const platform = cmap.readUInt16BE(4 + i * 8);
    const encoding = cmap.readUInt16BE(6 + i * 8);
    const offset = cmap.readUInt32BE(8 + i * 8);
    const isUnicodeBmp = (platform === 3 && encoding === 1) || (platform === 0 && encoding <= 3);
    if (isUnicodeBmp && cmap.readUInt16BE(offset) === 4) return format4Lookup(cmap.subarray(offset));
  }
  throw new Error('font has no format 4 Unicode cmap');
}

/** The glyphs listed by a Coverage table, in coverage index order. */
function coverageGlyphs(table: Buffer, at: number): number[] {
  const format = table.readUInt16BE(at);
  const count = table.readUInt16BE(at + 2);
  const glyphs: number[] = [];
  for (let i = 0; i < count; i++) {
    if (format === 1) glyphs.push(table.readUInt16BE(at + 4 + i * 2));
    else {
      const [start, end] = [table.readUInt16BE(at + 4 + i * 6), table.readUInt16BE(at + 6 + i * 6)];
      for (let g = start; g <= end; g++) glyphs.push(g);
    }
  }
  return glyphs;
}

/** Adds one single-substitution subtable (lookup type 1) to `map`. */
function singleSubstitution(gsub: Buffer, at: number, map: Map<number, number>): void {
  const format = gsub.readUInt16BE(at);
  const glyphs = coverageGlyphs(gsub, at + gsub.readUInt16BE(at + 2));
  glyphs.forEach((glyph, i) => {
    if (map.has(glyph)) return;
    map.set(glyph, format === 1 ? (glyph + gsub.readInt16BE(at + 4)) & 0xffff : gsub.readUInt16BE(at + 6 + i * 2));
  });
}

/** The glyph substitutions of the GSUB features tagged `tag` that are single substitutions (type 1, or 7 wrapping 1). */
function featureSubstitutions(gsub: Buffer | undefined, tag: string): Map<number, number> {
  const map = new Map<number, number>();
  if (!gsub) return map;
  const features = gsub.readUInt16BE(6);
  const lookups = gsub.readUInt16BE(8);
  for (let i = 0; i < gsub.readUInt16BE(features); i++) {
    if (gsub.toString('latin1', features + 2 + i * 6, features + 6 + i * 6) !== tag) continue;
    const feature = features + gsub.readUInt16BE(features + 6 + i * 6);
    for (let j = 0; j < gsub.readUInt16BE(feature + 2); j++) {
      const lookup = lookups + gsub.readUInt16BE(lookups + 2 + gsub.readUInt16BE(feature + 4 + j * 2) * 2);
      const type = gsub.readUInt16BE(lookup);
      for (let k = 0; k < gsub.readUInt16BE(lookup + 4); k++) {
        const sub = lookup + gsub.readUInt16BE(lookup + 6 + k * 2);
        if (type === 1) singleSubstitution(gsub, sub, map);
        else if (type === 7 && gsub.readUInt16BE(sub + 2) === 1) singleSubstitution(gsub, sub + gsub.readUInt32BE(sub + 4), map);
      }
    }
  }
  return map;
}

export function readWoffMetrics(woff: Buffer): FontMetrics {
  const tables = readTables(woff);
  const unitsPerEm = requireTable(tables, 'head').readUInt16BE(18);
  const numberOfHMetrics = requireTable(tables, 'hhea').readUInt16BE(34);
  const hmtx = requireTable(tables, 'hmtx');
  const cmapGlyph = unicodeCmap(requireTable(tables, 'cmap'));
  const required = featureSubstitutions(tables.get('GSUB'), 'rvrn');
  const glyphOf = (cp: number): number => {
    const glyph = cmapGlyph(cp);
    return required.get(glyph) ?? glyph;
  };
  return {
    unitsPerEm,
    advanceOf(codePoint) {
      const glyph = glyphOf(codePoint);
      if (glyph === 0) return undefined;
      const index = Math.min(glyph, numberOfHMetrics - 1);
      return hmtx.readUInt16BE(index * 4);
    },
  };
}
