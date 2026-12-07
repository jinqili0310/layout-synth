import { describe, expect, it } from 'vitest';
import { LayoutError, boxWidth, frameAt, frameRecord, presetFor } from '../src/index';

const golden = presetFor({ kind: 'golden' });

describe('frameAt (SPEC 3)', () => {
  it('derives the 12-column golden frame at 1440 px', () => {
    // C = min(1440 - 2*56, 1440) = 1328, x0 = 56, A = 1328 - 11*32 = 976.
    const frame = frameAt(golden, 1440);
    expect(frame.tier.columns).toBe(12);
    expect(frame.contentWidth).toBe(1328);
    expect(frame.left[0]).toBe(56);
    // L(3) = 56 + 3*32 + floor(3*976/12) = 396; R(8) = 56 + 8*32 + floor(9*976/12) = 1044.
    expect(frame.left[3]).toBe(396);
    expect(frame.right[8]).toBe(1044);
    expect(boxWidth(frame, 3, 6)).toBe(648);
    // Laptop 16:10 gives 900, monitor 16:9 gives 810.
    expect(frame.cap).toBe(810);
  });

  it('caps the content width and centres it on wide screens', () => {
    const frame = frameAt(golden, 2560);
    expect(frame.contentWidth).toBe(1440);
    expect(frame.left[0]).toBe(560);
    expect(frame.right[11]).toBe(2000);
  });

  it('uses the 4-column tier at 320 px and the 8-column tier at 918 px', () => {
    const narrow = frameAt(golden, 320);
    expect([narrow.tier.columns, narrow.contentWidth, boxWidth(narrow, 0, 4)]).toEqual([4, 288, 288]);
    expect(narrow.cap).toBe(568);
    const phone = frameAt(golden, 918);
    // C = 854, A = 686; text lane is columns 2 to 5: L(2) = 32 + 48 + 171 = 251, R(5) = 32 + 120 + 514 = 666.
    expect([phone.tier.columns, boxWidth(phone, 2, 4)]).toEqual([8, 415]);
    expect(phone.cap).toBe(423);
  });

  it('switches tiers exactly at 559/560 and 1023/1024', () => {
    expect([559, 560, 1023, 1024].map((w) => frameAt(golden, w).tier.columns)).toEqual([4, 8, 8, 12]);
  });

  it('writes the layout/1 frame record in canonical key order', () => {
    expect(JSON.stringify(frameRecord(frameAt(golden, 918)))).toBe('{"columns":8,"margin":32,"gutter":24,"rowGap":24,"sectionGap":56,"baseline":8}');
  });

  it('rejects widths outside 320 to 2560 and non-integers', () => {
    for (const w of [319, 2561, 400.5]) {
      expect(() => frameAt(golden, w)).toThrow(LayoutError);
      expect(() => frameAt(golden, w)).toThrow(expect.objectContaining({ code: 'layout.invalid-width' }));
    }
  });
});
