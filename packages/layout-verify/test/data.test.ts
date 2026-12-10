import { describe, expect, it } from 'vitest';
import pageSchema from '../../../docs/layout/schema/page.schema.json';
import presetsJson from '../../../docs/layout/data/presets.json';
import { DataError, LIMITS, checkPresetScales, imageCapAt } from '../src/data';

type PresetKey = keyof typeof presetsJson.presets;
type RawPreset = (typeof presetsJson.presets)['golden'];

function corrupt(key: PresetKey, change: (preset: RawPreset) => void): RawPreset {
  const copy: RawPreset = structuredClone(presetsJson.presets[key]);
  change(copy);
  return copy;
}

function tier(preset: RawPreset, index: number): RawPreset['tiers'][number] {
  const found = preset.tiers[index];
  if (!found) throw new Error(`no tier ${index}`);
  return found;
}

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

  it('accepts every preset as the SPEC 3.5 derivation from its exact ratio', () => {
    for (const [key, preset] of Object.entries(presetsJson.presets)) expect(() => checkPresetScales(key, preset)).not.toThrow();
  });

  it.each<[string, PresetKey, (p: RawPreset) => void, RegExp]>([
    ['a golden level-1 heading of 40 px', 'golden', (p) => { tier(p, 2).headingSizes[0] = 40; }, /tiers\[2\]\.headingSizes/],
    ['a type scale entry off by one', 'golden', (p) => { p.typeScale[3] = 67; }, /typeScale/],
    ['a gap outside the spacing scale', 'golden', (p) => { tier(p, 1).rowGap = 20; }, /tiers\[1\]\.rowGap/],
    ['a spacing scale with an extra member', 'golden', (p) => { p.spacingScale = [...p.spacingScale, 200]; }, /spacingScale/],
    ['a truncated ratio power', 'perfect-fourth', (p) => { p.ratioPowers[3] = 3160493; }, /ratioPowers/],
    ['a heading line height off the baseline', 'minor-third', (p) => { tier(p, 0).headingLineHeights[0] = 34; }, /headingLineHeights/],
  ])('rejects %s', (_name, key, change, field) => {
    const preset = corrupt(key, change);
    expect(() => checkPresetScales(key, preset)).toThrow(DataError);
    expect(() => checkPresetScales(key, preset)).toThrow(field);
  });
});
