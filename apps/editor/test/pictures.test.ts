/** Placeholder pictures: seeded flat SVG scenes in four theme colours, and their `picture:` sources. */
import { describe, expect, it } from 'vitest';
import {
  isPictureSrc, parsePictureSrc, pictureFor, pictureSrc, pictureSvg, SCENES, shuffled, SUBJECT_SCENES, type PicturePalette,
} from '../src/theme/pictures';

const PALETTE: PicturePalette = { sky: '#c2410c', far: '#fed7aa', near: '#111318', sun: '#ffffff' };
const OTHER: PicturePalette = { sky: '#0f172a', far: '#334155', near: '#94a3b8', sun: '#facc15' };
const ASPECTS: [number, number][] = [[2, 3], [1, 1], [16, 9], [4, 1]];
const ALL = [...SCENES, ...SUBJECT_SCENES];
const SHAPE = /<(rect|circle|ellipse|path|polygon) [^>]*\/>/g;

describe('pictureSvg', () => {
  it('is deterministic, and seeds and palettes change the picture', () => {
    for (const scene of ALL) {
      const svg = pictureSvg(scene, 42, [16, 9], PALETTE);
      expect(pictureSvg(scene, 42, [16, 9], PALETTE)).toBe(svg);
      expect(pictureSvg(scene, 43, [16, 9], PALETTE)).not.toBe(svg);
      expect(pictureSvg(scene, 42, [16, 9], OTHER)).not.toBe(svg);
    }
  });

  it('draws every scene at every aspect in flat palette colours on a full-size sky', () => {
    const colours = Object.values(PALETTE);
    for (const scene of ALL) {
      for (const [an, ad] of ASPECTS) {
        for (const seed of [0, 7, 4294967295]) {
          const svg = pictureSvg(scene, seed, [an, ad], PALETTE);
          const h = Math.max(1, Math.round((480 * ad) / an));
          const open = `<svg xmlns="http://www.w3.org/2000/svg" class="lp-pic" viewBox="0 0 480 ${h}" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" aria-hidden="true" data-scene="${scene}" data-seed="${seed}">`;
          expect(svg.startsWith(`${open}<rect x="0" y="0" width="480" height="${h}" fill="${PALETTE.sky}"/>`)).toBe(true);
          expect(svg.endsWith('</svg>')).toBe(true);
          const shapes = svg.slice(open.length, -'</svg>'.length);
          expect(shapes.replace(SHAPE, '')).toBe('');
          const fills = [...shapes.matchAll(SHAPE)].map((m) => /fill="([^"]*)"/.exec(m[0])?.[1]);
          expect(fills.every((f) => f !== undefined && colours.includes(f))).toBe(true);
          expect(new Set(fills).size).toBeGreaterThanOrEqual(3);
          expect(svg).not.toMatch(/stroke|opacity|gradient|filter|style=|<defs|<text|<use|transform|NaN|Infinity|\d\.\d\d/);
          expect(svg.length).toBeLessThan(4096);
        }
      }
    }
  });

  it('rejects colours that are not #rrggbb', () => {
    expect(() => pictureSvg('sun', 1, [1, 1], { ...PALETTE, near: 'red' })).toThrow(/near/);
    expect(() => pictureSvg('sun', 1, [1, 1], { ...PALETTE, sky: '#fff" onload="x' })).toThrow(/sky/);
  });
});

describe('picture sources', () => {
  it('round-trips and rejects anything malformed', () => {
    expect(pictureSrc('waves', 123)).toBe('picture:waves:123');
    for (const scene of ALL) expect(parsePictureSrc(pictureSrc(scene, 4294967295))).toEqual({ scene, seed: 4294967295 });
    for (const bad of ['picture:waves', 'picture:ocean:1', 'picture:waves:-1', 'picture:waves:1.5', 'picture:waves:4294967296',
      'picture:waves:01', 'picture:waves:1:2', 'picture:waves:', 'Picture:waves:1', 'https://x/a.png', ' picture:waves:1']) {
      expect(parsePictureSrc(bad)).toBeUndefined();
      expect(isPictureSrc(bad)).toBe(false);
    }
    expect(isPictureSrc('picture:plinth:0')).toBe(true);
  });

  it('derives a picture from a key and shuffles to a different seed, deterministically', () => {
    expect(pictureFor('block-1')).toEqual(pictureFor('block-1'));
    expect(pictureFor('block-1')).not.toEqual(pictureFor('block-2'));
    const picked = new Set(Array.from({ length: 50 }, (_, i) => pictureFor(`b${i}`).scene));
    expect(picked.size).toBe(SCENES.length);
    expect(SUBJECT_SCENES.some((scene) => picked.has(scene))).toBe(false);
    for (const scene of ALL) {
      for (const seed of [0, 1, 99, 4294967295]) {
        const next = shuffled(scene, seed);
        expect(next).toEqual(shuffled(scene, seed));
        expect(next.seed).not.toBe(seed);
        expect(isPictureSrc(pictureSrc(next.scene, next.seed))).toBe(true);
        if ((SUBJECT_SCENES as readonly string[]).includes(scene)) expect(next.scene).toBe(scene);
      }
    }
  });
});
