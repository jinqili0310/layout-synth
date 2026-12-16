import { describe, expect, it } from 'vitest';
import { compositeNeed, compositeParts, type CompositeBlock } from '@layout-synth/layout';
import { fittedSize, logoFileProblem } from '../src/io/logoFile';
import { compositeMarks } from '../src/model/compositeMarks';
import { menuLogo, withLogoImage, withoutLogoImage, withTopLogo } from '../src/model/logo';
import { withNavbar } from '../src/model/navbar';
import { siteTopBlock, type Site, type SitePage } from '../src/model/site';
import { readSite } from '../src/model/siteStore';
import { contrast } from '../src/theme/colour';
import { markColours } from '../src/theme/markColours';
import { PACKS, SECTION_COLOURS, schemeColours } from '../src/theme/packs';

const pages: SitePage[] = [{ id: 'home', title: 'Home' }, { id: 'shop', title: 'Shop' }];
const site: Site = { name: 'Harbour', top: true, hidden: ['home'], navbar: 'split', backToTop: { style: 'icon' }, menu: [{ page: 'shop' }] };
const wide = { src: 'data:image/png;base64,iVBORw0KGgo=', width: 256, height: 64 };

const reloaded = (s: Site) => JSON.stringify(readSite(JSON.parse(JSON.stringify(s))));

describe('the site logo', () => {
  it('is stored between the menu bar arrangement and Back to top, and a reload reads it back', () => {
    const shown = withLogoImage(withTopLogo(site, true), wide);
    expect(Object.keys(shown)).toEqual(['name', 'top', 'hidden', 'navbar', 'logo', 'backToTop', 'menu']);
    expect(reloaded(shown)).toBe(JSON.stringify(shown));
    expect(Object.keys(withNavbar(shown, 'button'))).toEqual(Object.keys(shown));
  });

  it('leaves a site without it exactly as it was', () => {
    expect(JSON.stringify(withTopLogo(withTopLogo(site, true), false))).toBe(JSON.stringify(site));
    expect(JSON.stringify(withoutLogoImage(withLogoImage(site, wide)))).toBe(JSON.stringify(withTopLogo(site, true)));
    expect(siteTopBlock(site, pages)).not.toHaveProperty('logo');
  });

  it('drops a stored picture that is not a picture data URL', () => {
    const bad = { ...site, logo: { image: { src: 'https://example.com/a.png', width: 10, height: 10 } } };
    expect(readSite(JSON.parse(JSON.stringify(bad)))).not.toHaveProperty('logo');
  });

  it('is as wide in the bar as the picture, from the initial square up to the limit', () => {
    expect(menuLogo(undefined)).toBeUndefined();
    expect(menuLogo({ image: wide })).toBeUndefined();
    expect(menuLogo({ top: true })).toBe(3);
    expect(menuLogo({ top: true, image: { ...wide, width: 32 } })).toBe(3);
    expect(menuLogo({ top: true, image: wide })).toBe(12);
    expect(menuLogo({ top: true, image: { ...wide, width: 128 } })).toBe(6);
    expect(menuLogo({ top: true, image: { ...wide, width: 1000 } })).toBe(12);
  });

  it('draws its box before the name, half an em clear, inside the brand chip', () => {
    const block = siteTopBlock(withLogoImage(site, { ...wide, width: 128 }), pages) as CompositeBlock;
    expect(block).toMatchObject({ logo: 6 });
    const height = compositeNeed(compositeParts(block), 16, 24, 1200);
    const marks = compositeMarks(block, 16, 24, 1200, height);
    const mark = marks.find((m) => m.cls === 'lc-mark');
    const brand = marks.find((m) => m.cls.includes('lc-brand'));
    expect(mark).toMatchObject({ width: 48, height: 24, text: 'H' });
    expect(brand && mark && brand.left - (mark.left + mark.width)).toBe(8);
  });
});

describe('the logo file', () => {
  it('takes PNG, JPEG, WebP and SVG within their sizes, and says what is wrong otherwise', () => {
    for (const type of ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']) expect(logoFileProblem({ type, size: 1000 })).toBeUndefined();
    expect(logoFileProblem({ type: 'image/gif', size: 1000 })).toMatch(/PNG, JPEG, WebP or SVG/);
    expect(logoFileProblem({ type: 'image/svg+xml', size: 300 * 1024 })).toMatch(/SVG is too big/);
    expect(logoFileProblem({ type: 'image/png', size: 3 * 1024 * 1024 })).toMatch(/picture is too big/);
  });

  it('is drawn down to 256 px on its longer side, keeping its shape, and never up', () => {
    expect(fittedSize(1024, 256)).toEqual({ width: 256, height: 64 });
    expect(fittedSize(300, 900)).toEqual({ width: 85, height: 256 });
    expect(fittedSize(40, 20)).toEqual({ width: 40, height: 20 });
  });
});

describe('the brand mark colours', () => {
  it('read in every pack and section colour: the letter on its box at 4.5:1', () => {
    for (const pack of PACKS) {
      for (const tone of SECTION_COLOURS) {
        const { mark, onMark } = markColours(schemeColours(pack, tone));
        expect(contrast(mark, onMark), `${pack.id} ${tone}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
