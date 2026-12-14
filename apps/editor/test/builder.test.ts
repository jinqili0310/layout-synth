/** The builder's model: undo history, ruler breakpoints, insertion points, block names and the downloaded file. */
import { solve } from '@layout-synth/layout';
import { describe, expect, it } from 'vitest';
import { buildPageHtml, fileNameFor, inlineFont, scriptJson } from '../src/export/html';
import type { ExportedPage } from '../src/export/types';
import { breakpointsOf, rulerTicks } from '../src/model/breakpoints';
import type { DocBlock, EditorDoc } from '../src/model/doc';
import type { PlacedBox } from '../src/model/geometry';
import { emptyHistory, record, redo, undo, HISTORY_LIMIT } from '../src/model/history';
import { insertionHint, insertionIndex } from '../src/model/insertion';
import { blockName, isAddKind, matchesSearch, PALETTE } from '../src/model/labels';
import { derivePage } from '../src/model/page';
import { dropTargetAt } from '../src/ui/useCanvasDrop';

const doc = (blocks: DocBlock[]): EditorDoc => ({ id: 'p', title: 't', heuristic: { kind: 'golden' }, blocks });
const blocks: DocBlock[] = [
  { id: 'a', kind: 'heading', level: 1, text: 'Welcome' },
  { id: 'b', kind: 'text', text: 'Some words here.' },
  { id: 'c', kind: 'image', src: 'sample:hills', aspect: [3, 2], alt: 'Hills' },
];

describe('history', () => {
  it('undoes and redoes, and a new change clears what could be redone', () => {
    let h = record(emptyHistory<number>(), 1, undefined, 0);
    h = record(h, 2, undefined, 10);
    const back = undo(h, 3);
    expect(back?.value).toBe(2);
    const again = back && redo(back.history, 2);
    expect(again?.value).toBe(3);
    const branched = back && record(back.history, 2, undefined, 20);
    expect(branched?.future).toEqual([]);
    expect(undo(emptyHistory<number>(), 1)).toBeUndefined();
  });

  it('makes one step of a quick run of edits with the same key, and keeps at most the limit', () => {
    let h = record(emptyHistory<string>(), 'a', 'block:x', 0);
    h = record(h, 'ab', 'block:x', 500);
    h = record(h, 'abc', 'block:y', 600);
    h = record(h, 'abcd', 'block:y', 2000);
    expect(h.past).toEqual(['a', 'abc', 'abcd']);
    let long = emptyHistory<number>();
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) long = record(long, i, undefined, i * 1000);
    expect(long.past).toHaveLength(HISTORY_LIMIT);
    expect(long.past[0]).toBe(5);
  });
});

describe('breakpoints', () => {
  it('are the tier starts and the row-instance starts of the solved layout', () => {
    const { page } = derivePage(doc(blocks));
    const layout = solve(page);
    const points = breakpointsOf(layout);
    expect(points.tiers).toEqual(layout.frames.slice(1).map((f) => f.from));
    for (const w of points.rows) {
      expect(layout.rows.some((r) => r.from === w)).toBe(true);
      expect(points.tiers).not.toContain(w);
    }
    expect([...points.rows].sort((x, y) => x - y)).toEqual(points.rows);
  });

  it('draw at most one tick per pixel, preferring the tier tick', () => {
    const ticks = rulerTicks({ tiers: [560], rows: [561, 600, 601] }, 320, 2560, 224);
    expect(ticks).toEqual([
      { x: 24, major: true, width: 560 },
      { x: 28, major: false, width: 600 },
    ]);
  });
});

describe('insertion', () => {
  it('goes at the insertion point, else after the selection, else at the end', () => {
    const d = doc(blocks);
    expect(insertionIndex(d, { id: 'b', where: 'before' }, 'c')).toBe(1);
    expect(insertionIndex(d, { id: 'b', where: 'after' }, undefined)).toBe(2);
    expect(insertionIndex(d, { id: 'gone', where: 'after' }, 'a')).toBe(1);
    expect(insertionIndex(d, undefined, undefined)).toBe(3);
  });

  it('is described by the block above it, or below it at the top', () => {
    const d = doc(blocks);
    expect(insertionHint(d, 1)).toBe('under Title "Welcome"');
    expect(insertionHint(d, 0)).toBe('above Title "Welcome"');
    expect(insertionHint(doc([]), 0)).toBe('as the first block of the page');
  });

  it('on a drop, is before or after the nearest box by which half the pointer is in', () => {
    const boxes: PlacedBox[] = [
      { id: 'a', kind: 'text', x: 0, y: 0, width: 100, height: 40, col: 0, span: 12 },
      { id: 'b', kind: 'text', x: 0, y: 60, width: 100, height: 40, col: 0, span: 12 },
    ];
    expect(dropTargetAt(boxes, 50, 10)).toEqual({ id: 'a', where: 'before' });
    expect(dropTargetAt(boxes, 50, 35)).toEqual({ id: 'a', where: 'after' });
    expect(dropTargetAt(boxes, 300, 95)).toEqual({ id: 'b', where: 'after' });
    expect(dropTargetAt([], 0, 0)).toBeUndefined();
  });

  it('on a drop on the left or right quarter of a box, goes beside it when a split is allowed', () => {
    const boxes: PlacedBox[] = [{ id: 'a', kind: 'text', x: 0, y: 0, width: 400, height: 40, col: 0, span: 12 }];
    const split = { x: 200, kind: 'column' as const, first: 6, second: 6, label: '6 of 12' };
    const splitAt = (): typeof split => split;
    expect(dropTargetAt(boxes, 390, 10, splitAt)).toEqual({ id: 'a', where: 'after', beside: true, side: 'right', split });
    expect(dropTargetAt(boxes, 10, 30, splitAt)).toEqual({ id: 'a', where: 'before', beside: true, side: 'left', split });
    expect(dropTargetAt(boxes, 200, 10, splitAt)).toEqual({ id: 'a', where: 'before' });
    expect(dropTargetAt(boxes, 390, 10, () => undefined)).toEqual({ id: 'a', where: 'before' });
  });
});

describe('labels', () => {
  it('name a block by its kind and the start of its text', () => {
    expect(blocks.map(blockName)).toEqual(['Title "Welcome"', 'Text "Some words here."', 'Image "Hills"']);
    expect(blockName({ id: 'x', kind: 'text', text: '' })).toBe('Text');
  });

  it('search the palette by name or description and recognise only palette kinds', () => {
    const items = PALETTE.flatMap((g) => g.items);
    const found = (q: string): string[] => items.filter((i) => matchesSearch(i, q)).map((i) => i.label);
    expect(found('small')).toEqual(['Small heading', 'Footer']);
    expect(found('small print')).toEqual(['Footer']);
    expect(items.every((i) => isAddKind(i.kind))).toBe(true);
    expect(isAddKind('video')).toBe(false);
  });
});

describe('download', () => {
  const page: ExportedPage = {
    title: 'My <page>',
    heuristic: { kind: 'golden' },
    layout: solve(derivePage(doc([{ id: 'a', kind: 'text', text: 'x' }])).page),
    blocks: [{ id: 'a', kind: 'text', text: '</script><b>' }],
    images: {},
  };

  it('is one self-contained file whose data cannot close its script element', () => {
    const html = buildPageHtml(page, { css: "@font-face{src:url('./f.woff')}", fontUrl: 'data:font/woff;base64,AA', runtime: 'run("</script>")' });
    expect(html).toContain('<title>My &lt;page&gt;</title>');
    expect(html).toContain("url('data:font/woff;base64,AA')");
    expect(html.match(/<\/script>/g)).toHaveLength(2);
    const data = /id="page-data">(.*)<\/script>/.exec(html)?.[1] ?? '';
    expect(JSON.parse(data)).toEqual(JSON.parse(JSON.stringify(page)));
    expect(scriptJson('\u2028')).toBe('"\\u2028"');
    expect(inlineFont('src: url(a.woff)', 'X')).toBe("src: url('X')");
  });

  it('is named after the page title', () => {
    expect(fileNameFor('My page!')).toBe('my-page.html');
    expect(fileNameFor('***')).toBe('page.html');
  });
});
