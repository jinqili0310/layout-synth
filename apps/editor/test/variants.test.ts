/** "Try another layout" as a choice: the options, their de-duplication and labels, and what a pick or a cancel does. */
import { solve, type Block } from '@layout-synth/layout';
import { verify } from '@layout-synth/layout-verify';
import { describe, expect, it } from 'vitest';
import type { DocBlock, EditorDoc } from '../src/model/doc';
import { placeLayout, type PlacedBox } from '../src/model/geometry';
import { emptyHistory, record, undo } from '../src/model/history';
import { describeLayout, distinctOptions, layoutSignature } from '../src/model/optionLabels';
import { derivePage } from '../src/model/page';
import { home } from '../src/model/starterPages';
import { readDoc } from '../src/model/storage';
import { withFooterArrangement } from '../src/model/siteArrangements';
import { withNavbar } from '../src/model/navbar';
import { composePage, newFooter, SITE_FOOTER, SITE_TOP, splitPage, type Site, type SitePage } from '../src/model/site';
import { currentStyle, layoutOptions, sectionPart } from '../src/model/variants';

const TEXT = 'Roasted every Tuesday in small batches, and posted the same day.';
const PAIRS: DocBlock[] = [
  { id: 'h', kind: 'heading', level: 2, text: 'Our coffees' },
  { id: 'p1', kind: 'image', src: 'a.jpg', aspect: [4, 3], alt: 'A' },
  { id: 't1', kind: 'text', text: TEXT },
  { id: 'p2', kind: 'image', src: 'b.jpg', aspect: [4, 3], alt: 'B' },
  { id: 't2', kind: 'text', text: TEXT },
];
const doc = (blocks: DocBlock[]): EditorDoc => ({ id: 'p', title: 't', heuristic: { kind: 'golden' }, blocks });

/** Each option solved and placed at a width, with its section's boxes, as the picker's worker gives them. */
function solved(d: EditorDoc, key: string, w: number): { option: ReturnType<typeof layoutOptions>[number]; boxes: PlacedBox[]; violations: number }[] {
  const ids = new Set(sectionPart(d, key).blocks.map((b) => b.id));
  return layoutOptions(d, key).map((option) => {
    const page = derivePage(option.doc).drawn;
    const layout = solve(page);
    const placed = placeLayout(layout, new Map<string, Block>(page.blocks.map((b) => [b.id, b])), page, w);
    return { option, boxes: placed.boxes.filter((b) => ids.has(b.id)), violations: verify(page, layout).violations.length };
  });
}

const box = (id: string, kind: string, x: number, y: number, width: number): PlacedBox => ({ id, kind, x, y, width, height: 100 } as PlacedBox);

describe('layout options', () => {
  it('lists the current layout, then the styles that suit the section, then the other cost profiles', () => {
    const keys = layoutOptions(doc(PAIRS), 'h').map((o) => o.key);
    expect(keys[0]).toBe('current');
    expect(keys).toContain('style:zigzag');
    expect(keys).toContain('style:picture-left');
    expect(keys.filter((k) => k.startsWith('variant:')).length).toBeGreaterThan(0);
    const plain = layoutOptions(doc([PAIRS[0] as DocBlock, { id: 'a', kind: 'text', text: TEXT }, { id: 'b', kind: 'text', text: TEXT }]), 'h').map((o) => o.key);
    expect(plain.some((k) => k === 'style:zigzag' || k === 'style:picture-left')).toBe(false);
  });

  it('keeps the chosen style and the order it started from, and reads it back while the blocks still match', () => {
    const d = doc(PAIRS);
    const zigzag = layoutOptions(d, 'h').find((o) => o.key === 'style:zigzag');
    expect(zigzag?.doc.styles).toEqual({ h: { style: 'zigzag', order: ['h', 'p1', 't1', 'p2', 't2'] } });
    expect(zigzag && currentStyle(zigzag.doc, 'h')).toBe('zigzag');
    expect(currentStyle(d, 'h')).toBeUndefined();
    const fromZigzag = zigzag ? layoutOptions(zigzag.doc, 'h').find((o) => o.key === 'style:picture-right') : undefined;
    const direct = layoutOptions(d, 'h').find((o) => o.key === 'style:picture-right');
    expect(fromZigzag?.doc.blocks).toEqual(direct?.doc.blocks);
  });

  it('shows each distinct layout once, the current one first and marked, all with 0 violations, at 1440 and 820', () => {
    for (const w of [1440, 820]) {
      const all = solved(doc(PAIRS), 'h', w);
      const shown = distinctOptions(all, undefined);
      expect(shown[0]?.current).toBe(true);
      expect(shown.filter((o) => o.current)).toHaveLength(1);
      expect(shown.length).toBeGreaterThan(2);
      expect(shown.length).toBeLessThan(all.length);
      expect(new Set(shown.map((o) => o.label)).size).toBe(shown.length);
      expect(new Set(shown.map((o) => layoutSignature(o.boxes))).size).toBe(shown.length);
      expect(new Set(all.map((o) => layoutSignature(o.boxes))).size).toBe(shown.length);
      expect(all.every((o) => o.violations === 0)).toBe(true);
    }
  });

  it('offers at least five distinct layouts on a starter Home section', () => {
    const d = home();
    const key = sectionPart(d, 'home-week').blocks.length > 0 ? 'home-week' : 'start';
    expect(distinctOptions(solved(d, key, 1440), undefined).length).toBeGreaterThanOrEqual(5);
  });
});

describe('option labels', () => {
  it('names a layout by where its pictures sit, in fixed rules', () => {
    const h = box('h', 'heading', 0, 0, 1200);
    expect(describeLayout([h, box('p', 'image', 0, 100, 600), box('t', 'text', 600, 100, 600)])).toBe('Picture left');
    expect(describeLayout([h, box('t', 'text', 0, 100, 600), box('p', 'image', 600, 100, 600)])).toBe('Picture right');
    expect(describeLayout([h, box('p', 'image', 0, 100, 600), box('t', 'text', 600, 100, 600), box('u', 'text', 0, 200, 600), box('q', 'image', 600, 200, 600)])).toBe('Zigzag');
    expect(describeLayout([h, box('p', 'image', 0, 100, 1200), box('t', 'text', 200, 200, 800)])).toBe('Wide picture');
    expect(describeLayout([h, box('a', 'text', 200, 100, 800), box('b', 'text', 200, 200, 800)])).toBe('Stacked');
    expect(describeLayout([h, box('a', 'card', 0, 100, 400), box('b', 'card', 400, 100, 400), box('c', 'card', 800, 100, 400)])).toBe('3 across');
  });

  it('calls a style by its name and the current layout by its style', () => {
    const d = doc(PAIRS);
    const zigzag = layoutOptions(d, 'h').find((o) => o.key === 'style:zigzag');
    const shown = zigzag ? distinctOptions(solved(zigzag.doc, 'h', 1440), currentStyle(zigzag.doc, 'h')) : [];
    expect(shown[0]).toMatchObject({ current: true, label: 'Zigzag' });
  });
});

describe('pick and cancel', () => {
  it('a pick is one undo step back to the page as it was', () => {
    const before = doc(PAIRS);
    const option = layoutOptions(before, 'h').find((o) => o.key === 'style:picture-right');
    expect(option).toBeDefined();
    const history = record(emptyHistory<EditorDoc>(), before, undefined, 0);
    expect(history.past).toHaveLength(1);
    expect(undo(history, option?.doc ?? before)?.value).toBe(before);
  });

  it('listing the options changes nothing, so a cancel leaves the page as it was', () => {
    const before = doc(PAIRS);
    const copy = JSON.stringify(before);
    layoutOptions(before, 'h');
    expect(JSON.stringify(before)).toBe(copy);
    expect(before).not.toHaveProperty('styles');
  });

  it('stores the chosen style with the page, and an old page reads back with no style key', () => {
    const picked = layoutOptions(doc(PAIRS), 'h').find((o) => o.key === 'style:zigzag')?.doc;
    expect(readDoc(JSON.parse(JSON.stringify(picked)))?.styles).toEqual(picked?.styles);
    expect(readDoc(JSON.parse(JSON.stringify(doc(PAIRS))))).not.toHaveProperty('styles');
    expect(readDoc({ ...doc(PAIRS), styles: { h: { style: 'free-form', order: [] } } })?.styles?.h).toBeUndefined();
  });
});

describe('the top and bottom of every page (R59)', () => {
  const pages: SitePage[] = [{ id: 'home', title: 'Home' }, { id: 'shop', title: 'Shop' }];
  const site: Site = { name: 'Harbour', top: true, navbar: 'centred', footer: newFooter('Harbour') };
  const page = doc(PAIRS);
  const shown = composePage(page, site, pages);

  it('offers every menu bar arrangement, the current one first, each distinct and named', () => {
    const options = layoutOptions(shown, SITE_TOP);
    expect(options.map((o) => o.arrangement)).toEqual(['centred', 'inline', 'split', 'middle', 'button', 'compact']);
    expect(options[0]?.key).toBe('current');
    const shownOptions = distinctOptions(solved(shown, SITE_TOP, 1440), undefined);
    expect(shownOptions.map((o) => o.label)).toEqual(['Centred', 'In a row', 'Links right', 'Links centred', 'With a button', 'Compact']);
    expect(shownOptions[0]?.current).toBe(true);
  });

  it('offers every footer arrangement', () => {
    expect(layoutOptions(shown, SITE_FOOTER).map((o) => o.label)).toEqual(['Columns', 'Centred', 'One row']);
  });

  it('a pick sets the site’s arrangement as the Site panel does, and nothing else', () => {
    const top = layoutOptions(shown, SITE_TOP).find((o) => o.arrangement === 'inline');
    const back = top && splitPage(top.doc, page, site);
    expect(back?.page).toBe(page);
    expect(back?.site).toEqual(withNavbar(site, 'inline'));
    const footer = layoutOptions(shown, SITE_FOOTER).find((o) => o.arrangement === 'row');
    expect(footer && splitPage(footer.doc, page, site).site).toEqual(withFooterArrangement(site, 'row'));
    expect(splitPage(shown, page, site).site).toBe(site);
  });
});
