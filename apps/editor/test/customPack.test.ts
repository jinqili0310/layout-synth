import { describe, expect, it } from 'vitest';
import { customFailures, customId, deriveCustom, readCustomId, type Base } from '../src/theme/customPack';
import { hexToOklch, oklchToHex } from '../src/theme/oklch';
import { isPackId, packById, PACKS, ROLES } from '../src/theme/packs';
import { setTheme } from '../src/model/edits';
import { readDoc } from '../src/model/storage';
import { starterPages } from '../src/model/starter';

/** Hues every 15° at several lightness and chroma values, plus the edge cases. */
function sweep(): string[] {
  const out = ['#ffffff', '#000000', '#ffff00', '#b58900', '#808080', '#ff0000', '#00ff00', '#0000ff', '#00ffff', '#ff00ff'];
  for (let h = 0; h < 360; h += 15) {
    for (const l of [0.2, 0.35, 0.5, 0.65, 0.8, 0.95]) for (const c of [0.02, 0.08, 0.15, 0.3]) out.push(oklchToHex({ l, c, h }));
  }
  return out;
}

describe('Your colour (R38)', () => {
  it('meets every contrast rule in every section colour across the sweep, on both bases', () => {
    const failures: string[] = [];
    for (const hex of sweep()) {
      for (const base of ['light', 'dark'] as Base[]) {
        const { pack } = deriveCustom({ hex, base, fonts: 'classic' });
        for (const f of customFailures(pack)) failures.push(`${hex}/${base}: ${f}`);
      }
    }
    expect(failures).toEqual([]);
  });

  it('is deterministic and gives every role a #rrggbb colour', () => {
    for (const hex of sweep().slice(0, 60)) {
      const a = deriveCustom({ hex, base: 'light', fonts: 'harbour' });
      const b = deriveCustom({ hex, base: 'light', fonts: 'harbour' });
      expect(a).toEqual(b);
      expect(Object.keys(a.pack.roles).sort()).toEqual([...ROLES].sort());
      for (const v of Object.values(a.pack.roles)) expect(v).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('keeps a pick that already passes as the accent, unchanged', () => {
    const r = deriveCustom({ hex: '#1d4ed8', base: 'light', fonts: 'classic' });
    expect(r.pack.roles.accent).toBe('#1d4ed8');
    expect(r.adjusted).toBeUndefined();
  });

  it('nudges a pale pick to the nearest passing lightness, keeping its hue', () => {
    for (const [hex, base] of [['#ffff00', 'light'], ['#b58900', 'light'], ['#000000', 'dark'], ['#1e3a8a', 'dark']] as const) {
      const r = deriveCustom({ hex, base, fonts: 'classic' });
      const to = r.adjusted?.to ?? '';
      expect(r.adjusted?.from).toBe(hex);
      expect(to).toBe(r.pack.roles.accent);
      expect(customFailures(r.pack)).toEqual([]);
      const [seed, got] = [hexToOklch(hex), hexToOklch(to)];
      if (seed.c > 0.05) expect(Math.abs(got.h - seed.h)).toBeLessThan(6);
      // One step further back toward the pick fails: the nudge is the smallest that passes.
      const back = oklchToHex({ ...got, l: got.l + (base === 'light' ? 0.01 : -0.01) });
      const worse = deriveCustom({ hex: back, base, fonts: 'classic' });
      expect(worse.adjusted).toBeDefined();
    }
  });

  it('round-trips the pick through the id and resolves it as a pack with the chosen pairing', () => {
    const id = customId({ hex: '#B58900', base: 'dark', fonts: 'letter' });
    expect(id).toBe('custom-b58900-dark-letter');
    expect(readCustomId(id)).toEqual({ hex: '#b58900', base: 'dark', fonts: 'letter' });
    expect(isPackId(id)).toBe(true);
    const pack = packById(id);
    expect(pack.id).toBe(id);
    expect(pack.dark).toBe(true);
    expect(pack.fonts).toEqual(PACKS.find((p) => p.id === 'letter')?.fonts);
    for (const bad of ['custom-b58900-dark-nope', 'custom-zz8900-light-classic', 'custom-b58900-dim-classic']) expect(isPackId(bad)).toBe(false);
    expect(packById('custom-b58900-dark-nope').id).toBe('classic');
  });

  it('stores the pick as the doc\'s theme and leaves docs without one byte-identical', () => {
    for (const doc of starterPages()) {
      const bytes = JSON.stringify(readDoc(doc));
      expect(JSON.stringify(readDoc(JSON.parse(bytes)))).toBe(bytes);
      const custom = setTheme(doc, 'custom-1d4ed8-light-letter');
      expect(readDoc(JSON.parse(JSON.stringify(custom)))?.theme).toBe('custom-1d4ed8-light-letter');
      expect(JSON.stringify(setTheme(custom, doc.theme ?? 'classic'))).toBe(JSON.stringify(doc));
    }
    expect(readDoc({ ...starterPages()[0], theme: 'custom-1d4ed8-light-nope' })?.theme).toBeUndefined();
  });
});
