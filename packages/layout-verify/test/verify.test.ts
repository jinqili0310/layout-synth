import { describe, expect, it } from 'vitest';
import { verify } from '../src/verify';
import { VIOLATION_CODES } from '../src/types';
import { VARIANTS } from './fixtures/variants';
import { boxAt, frameAt, loadBase, rowAt } from './helpers';

describe('verify on hand-made fixtures', () => {
  it('passes the base fixture at every width', () => {
    const { page, layout } = loadBase();
    expect(verify(page, layout)).toEqual({ format: 'layout-report/1', ok: true, truncated: false, counts: {}, violations: [] });
  });

  it('has one failing fixture for every violation code', () => {
    expect(new Set(VARIANTS.map((v) => v.expect.code))).toEqual(new Set(VIOLATION_CODES));
  });

  it.each(VARIANTS)('reports exactly $expect.code for $name', ({ expect: wanted, apply }) => {
    const { page, layout } = apply(loadBase());
    const report = verify(page, layout);
    expect(report.ok).toBe(false);
    expect(Object.keys(report.counts)).toEqual([wanted.code]);
    const first = report.violations[0];
    expect(first?.block).toBe(wanted.block);
    expect(first?.from).toBe(wanted.from);
  });

  it('reports the exact width run of the landscape-phone cap', () => {
    const variant = VARIANTS.find((v) => v.expect.code === 'cap.image');
    if (!variant) throw new Error('missing cap.image variant');
    const { page, layout } = variant.apply(loadBase());
    // A 13:6 phone is floor(w * 6 / 13) px tall: below 320 up to w = 693.
    expect(verify(page, layout).violations.map((v) => [v.from, v.to])).toEqual([[568, 693]]);
  });

  it('reports widths covered by two frames, evaluating them with the first', () => {
    const { page, layout } = loadBase();
    frameAt(layout, 1).to = 1030;
    const report = verify(page, layout);
    expect(report.violations.map((v) => [v.code, v.from, v.to])).toEqual([
      ['coverage.width', 1024, 1030],
      ['frame', 1024, 1030],
    ]);
  });

  it('accepts a row height that changes inside a row instance', () => {
    const { page, layout } = loadBase();
    rowAt(layout, 0, 3).height = [[320, 176], [420, 248], [500, 288]];
    expect(verify(page, layout).ok).toBe(true);
  });

  it('rejects two adjacent frames with the same values', () => {
    const { page, layout } = loadBase();
    const split = structuredClone(frameAt(layout, 2));
    frameAt(layout, 2).to = 1999;
    split.from = 2000;
    layout.frames.push(split);
    const report = verify(page, layout);
    expect(report.violations.map((v) => [v.code, v.from])).toEqual([['layout.format', 2000]]);
  });

  it('checks each row instance in the tier of the width, not of its first width', () => {
    const { page, layout } = loadBase();
    rowAt(layout, 0, 1).to = 600;
    Object.assign(rowAt(layout, 1, 1), { from: 601, height: [[601, 24]] });
    const report = verify(page, layout);
    expect(report.violations.map((v) => [v.code, v.block, v.from, v.to])).toEqual([['fill.lane', 't1', 560, 600]]);
  });

  it('does not check the rest of a row that fails align.column (SPEC 6.4)', () => {
    const { page, layout } = loadBase();
    const heading = rowAt(layout, 0, 0);
    heading.lane = 'text';
    Object.assign(boxAt(layout, 0, 0, 0), { span: 5, fontSize: 20 });
    page.blocks = page.blocks.map((b) => (b.id === 'tB' ? { id: 'tB', kind: 'buttons', labels: ['Go'] } : b));
    for (const tier of [0, 1, 2]) boxAt(layout, tier, 2, 1).span = 8;
    const report = verify(page, layout);
    expect(report.violations.map((v) => [v.code, v.block, v.from, v.to])).toEqual([
      ['align.column', 'h', 320, 559],
      ['align.column', 'tB', 320, 2560],
    ]);
  });

  it('lists at most maxViolations and says it truncated', () => {
    const { page, layout } = loadBase();
    for (const tier of [0, 2]) rowAt(layout, tier, 1).height = [[rowAt(layout, tier, 1).from, 25]];
    const report = verify(page, layout, { maxViolations: 1 });
    expect(report.violations).toHaveLength(1);
    expect(report.truncated).toBe(true);
  });
});
