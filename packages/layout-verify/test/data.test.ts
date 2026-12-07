import { describe, expect, it } from 'vitest';
import pageSchema from '../../../docs/layout/schema/page.schema.json';
import { LIMITS, imageCapAt } from '../src/data';

describe('contract data', () => {
  it('page.schema.json repeats the numbers in limits.json', () => {
    const defs = pageSchema.definitions;
    expect(pageSchema.properties.blocks.maxItems).toBe(LIMITS.maxBlocks);
    expect(defs.BlockId.pattern).toBe(LIMITS.idPattern);
    expect(defs.MinWidth.maximum).toBe(LIMITS.boxWidth.minWidthAtMost);
    expect(defs.MaxWidth.minimum).toBe(LIMITS.boxWidth.maxWidthAtLeast);
    expect(defs.ImageBlock.properties.cropTolerance.minimum).toBe(LIMITS.image.cropToleranceRange[0]);
    expect(defs.ImageBlock.properties.cropTolerance.maximum).toBe(LIMITS.image.cropToleranceRange[1]);
    expect(defs.TextBlock.properties.text.allOf[1]?.maxLength).toBe(LIMITS.text.maxChars);
    expect(defs.HeadingBlock.properties.text.allOf[1]?.maxLength).toBe(LIMITS.heading.maxChars);
  });

  it('caps image height by the shortest device at each width (SPEC 7)', () => {
    expect(imageCapAt(320)).toBe(568); // 9:16 portrait phone
    expect(imageCapAt(918)).toBe(423); // 19.5:9 landscape phone
    expect(imageCapAt(1024)).toBe(768); // 4:3 tablet landscape (3:4 portrait is 1365)
    expect(imageCapAt(2560)).toBe(1080); // 16:9 and 21:9
  });
});
