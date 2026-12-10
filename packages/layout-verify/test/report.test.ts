import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import reportSchema from '../../../docs/layout/schema/report.schema.json';
import { Collector, buildReport, formatReport } from '../src/report';
import { VIOLATION_CODES } from '../src/types';

/** The codes of the SPEC 6 tables, top to bottom. */
function specCodes(): string[] {
  const spec = readFileSync(new URL('../../../docs/layout/SPEC.md', import.meta.url), 'utf8');
  const section = spec.slice(spec.indexOf('\n## 6. '), spec.indexOf('\n## 7. '));
  return [...section.matchAll(/^\| `([a-zA-Z.]+)` \|/gm)].map((m) => m[1] ?? '');
}

describe('report', () => {
  it('orders codes as the SPEC 6 tables do, in the code and in report.schema.json', () => {
    expect(specCodes()).toHaveLength(22);
    expect([...VIOLATION_CODES]).toEqual(specCodes());
    expect(reportSchema.properties.violations.items.properties.code.enum).toEqual(specCodes());
  });

  it('merges consecutive widths per code and block, keeping the first details', () => {
    const c = new Collector();
    c.add('clip.text', 'a', 320, 'first');
    c.add('clip.text', 'b', 320, 'other block');
    c.add('clip.text', 'a', 321, 'second');
    c.add('clip.text', 'a', 321, 'same width again');
    c.add('clip.text', 'a', 330, 'after a gap');
    expect(c.violations()).toEqual([
      { code: 'clip.text', block: 'a', from: 320, to: 321, details: 'first' },
      { code: 'clip.text', block: 'b', from: 320, to: 320, details: 'other block' },
      { code: 'clip.text', block: 'a', from: 330, to: 330, details: 'after a gap' },
    ]);
  });

  it('sorts by code order, then width, then block, and counts before truncating', () => {
    const report = buildReport([
      { code: 'cap.image', block: 'z', from: 320, to: 320, details: '' },
      { code: 'frame', from: 900, to: 900, details: '' },
      { code: 'clip.text', block: 'b', from: 400, to: 400, details: '' },
      { code: 'clip.text', block: 'a', from: 400, to: 400, details: '' },
    ], 3);
    expect(report.violations.map((v) => `${v.code}:${v.block ?? ''}`)).toEqual(['frame:', 'clip.text:a', 'clip.text:b']);
    expect(report.counts).toEqual({ frame: 1, 'clip.text': 2, 'cap.image': 1 });
    expect(report.truncated).toBe(true);
    expect(formatReport(report)).toContain('(1 more not shown)');
  });
});
