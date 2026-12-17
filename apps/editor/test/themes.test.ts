import { describe, expect, it } from 'vitest';
import { contrast, nearestSectionColour, PACKS, packById, picturePalette, readSectionColour, ROLES, RULES, schemeColours, SECTION_COLOURS, SLOTS, slotRole } from '../src/theme/packs';
import { themeCss } from '../src/theme/css';
import { readDoc } from '../src/model/storage';
import { randomDoc } from '../src/model/samples';
import { derivePage } from '../src/model/page';
import { cssFamily, layoutFonts } from '../src/theme/fonts';

describe('theme packs (docs/editor/themes.json)', () => {
  it('has 6 to 8 packs with unique ids, a dark one and Classic', () => {
    expect(PACKS.length).toBeGreaterThanOrEqual(6);
    expect(PACKS.length).toBeLessThanOrEqual(8);
    expect(new Set(PACKS.map((p) => p.id)).size).toBe(PACKS.length);
    expect(PACKS.some((p) => p.dark)).toBe(true);
    expect(packById(undefined).id).toBe('classic');
  });

  it('gives every role a #rrggbb colour in every pack', () => {
    for (const pack of PACKS) {
      expect(Object.keys(pack.roles).sort()).toEqual([...ROLES].sort());
      for (const hex of Object.values(pack.roles)) expect(hex).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('maps every slot of every section colour to a known role', () => {
    for (const tone of SECTION_COLOURS) for (const slot of SLOTS) expect(ROLES).toContain(slotRole(tone, slot));
  });

  it('meets every contrast rule in every pack and section colour', () => {
    const failures: string[] = [];
    for (const pack of PACKS) {
      for (const tone of SECTION_COLOURS) {
        const c = schemeColours(pack, tone);
        for (const rule of RULES) {
          const ratio = contrast(c[rule.fg], c[rule.bg]);
          if (ratio < rule.min) failures.push(`${pack.id}/${tone}: ${rule.fg} on ${rule.bg} ${ratio.toFixed(2)} < ${rule.min} (${rule.use})`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it('computes WCAG contrast', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });

  it('gives an accent and a soft section clearly different picture palettes', () => {
    for (const pack of PACKS) {
      const a = picturePalette(pack, 'accent');
      const s = picturePalette(pack, 'soft');
      expect(a.sky).not.toBe(s.sky);
    }
  });

  it('writes a CSS rule per section colour using only pack colours', () => {
    for (const pack of PACKS) {
      const css = themeCss(pack);
      for (const tone of SECTION_COLOURS) expect(css).toContain(`.lp-tone-${tone}{`);
      const colours = new Set(Object.values(pack.roles));
      for (const hex of css.match(/#[0-9a-f]{6}/g) ?? []) expect(colours.has(hex)).toBe(true);
    }
  });
});

describe('section colour mapping', () => {
  const classic = packById('classic');
  it('maps old tone names', () => {
    expect(readSectionColour(classic, 'white')).toBe('background');
    expect(readSectionColour(classic, 'grey')).toBe('soft');
    expect(readSectionColour(classic, 'dark')).toBe('inverse');
    expect(readSectionColour(classic, 'accent')).toBe('accent');
    expect(readSectionColour(classic, 'soft')).toBe('soft');
  });

  it('maps raw colours to the nearest section background and rejects the rest', () => {
    expect(nearestSectionColour(classic, '#000')).toBe('inverse');
    expect(readSectionColour(classic, 'rgb(254, 254, 254)')).toBe('background');
    expect(readSectionColour(classic, '#c2410d')).toBe('accent');
    expect(readSectionColour(classic, 'hotpink')).toBeUndefined();
    expect(readSectionColour(classic, 'rgba(0,0,0,0.5)')).toBeUndefined();
    expect(readSectionColour(classic, 42)).toBeUndefined();
  });
});

describe('the theme in a doc', () => {
  const base = { id: 'p', title: 't', heuristic: { kind: 'golden' }, blocks: [{ id: 'a', kind: 'text', text: 'x' }] };

  it('keeps a known pack, drops Classic and unknown packs', () => {
    expect(readDoc({ ...base, theme: 'nightshade' })?.theme).toBe('nightshade');
    expect(readDoc({ ...base, theme: 'classic' })?.theme).toBeUndefined();
    expect(readDoc({ ...base, theme: '#ff00ff' })?.theme).toBeUndefined();
  });

  it('maps a raw section colour against the doc\'s own pack', () => {
    const doc = readDoc({ ...base, theme: 'nightshade', tones: { a: packById('nightshade').roles.accent } });
    expect(doc?.tones).toEqual({ a: 'accent' });
  });

  it('turns an old hsl() sample picture into a generated picture, the same one each time', () => {
    const old = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"><rect fill="hsl(210,40%,80%)"/></svg>')}`;
    const read = (): string | undefined => {
      const block = readDoc({ ...base, blocks: [{ id: 'i', kind: 'image', src: old, aspect: [16, 9] }] })?.blocks[0];
      return block?.kind === 'image' ? block.src : undefined;
    };
    expect(read()).toMatch(/^picture:[a-z]+:\d+$/);
    expect(read()).toBe(read());
  });

  it('names a font pairing from the bundled list, set as CSS variables', () => {
    expect(packById('classic').fonts).toEqual({ display: 'inter', body: 'inter' });
    expect(layoutFonts(packById('classic'))).toBeUndefined();
    expect(new Set(PACKS.map((p) => `${p.fonts.display}/${p.fonts.body}`)).size).toBe(PACKS.length);
    for (const pack of PACKS) expect(themeCss(pack)).toContain(`--lp-display:'${cssFamily(pack.fonts.display)}';--lp-body:'${cssFamily(pack.fonts.body)}'`);
  });

  it('reaches the solver only through its fonts: colours never change the derived page', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const doc = randomDoc('r', { seed, blocks: 4 + (seed % 9) });
      const plain = derivePage(doc).page;
      expect(plain.fonts).toBeUndefined();
      for (const pack of PACKS) {
        const { fonts, ...rest } = derivePage({ ...doc, theme: pack.id }).page;
        expect(JSON.stringify(rest)).toBe(JSON.stringify(plain));
        expect(fonts).toEqual(layoutFonts(pack));
        expect(derivePage({ ...doc, theme: pack.id }).problems).toEqual(derivePage(doc).problems);
      }
    }
  });
});
