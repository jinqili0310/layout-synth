/** Reads advance widths from a WOFF 1.0 font: the head, hhea, cmap and hmtx tables only. */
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

export function readWoffMetrics(woff: Buffer): FontMetrics {
  const tables = readTables(woff);
  const unitsPerEm = requireTable(tables, 'head').readUInt16BE(18);
  const numberOfHMetrics = requireTable(tables, 'hhea').readUInt16BE(34);
  const hmtx = requireTable(tables, 'hmtx');
  const glyphOf = unicodeCmap(requireTable(tables, 'cmap'));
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
