/** Composite blocks in the editor (SPEC 2.5): turning them into layout blocks, storing them and drawing them. */
import { COMPOSITE_KINDS, compositeParts, partLayout, validatePage, type CompositeBlock } from '@layout-synth/layout';
import { describe, expect, it } from 'vitest';
import { compositeCandidate, defaultComposite, isDocComposite, type DocComposite } from '../src/model/compositeDoc';
import { compositeMarks } from '../src/model/compositeMarks';
import { PALETTE } from '../src/model/labels';
import { blockStatus, derivePage } from '../src/model/page';
import { websiteDoc } from '../src/model/samples';
import { readDoc } from '../src/model/storage';
import { newBlock } from '../src/ui/useEditing';

const check = (block: unknown) => validatePage({ format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks: [block as CompositeBlock] });

describe('compositeCandidate', () => {
  it('normalises texts, drops empty entries and leaves out empty optional fields', () => {
    const quote: DocComposite = { id: 'q', kind: 'quote', text: '  \u201CSo\u201D  good ', cite: ' ' };
    expect(compositeCandidate(quote)).toEqual({ id: 'q', kind: 'quote', text: '"So" good' });
    const list: DocComposite = { id: 'l', kind: 'list', style: 'numbered', items: ['One', '  ', 'Two'] };
    expect(compositeCandidate(list)).toEqual({ id: 'l', kind: 'list', style: 'numbered', items: ['One', 'Two'] });
    const chart: DocComposite = { id: 'c', kind: 'chart', title: 'T', bars: [{ label: 'A', value: 3 }, { label: ' ', value: 9 }] };
    expect(compositeCandidate(chart)).toEqual({ id: 'c', kind: 'chart', title: 'T', bars: [{ label: 'A', value: 3 }] });
  });
});

describe('composite block status', () => {
  it('lays out a filled block, shows a stand-in for an empty one and explains a broken one', () => {
    const { page, problems, placeholders } = derivePage({ id: 'p', title: 't', heuristic: { kind: 'golden' }, blocks: [
      { id: 'a', kind: 'qa', question: 'Why?', answer: 'Because.' },
      { id: 'b', kind: 'qa', question: ' ', answer: '' },
      { id: 'c', kind: 'buttons', labels: ['One', 'Two', 'Three', 'Four'] },
      { id: 'd', kind: 'divider' },
    ] });
    expect(page.blocks.map((b) => b.id)).toEqual(['a', 'd']);
    expect(placeholders.get('b')).toBe('empty');
    expect(placeholders.get('c')).toBe('problem');
    expect(problems.get('c')?.message).toMatch(/1 to 3 entries/);
    const b = blockStatus({ id: 'b', kind: 'qa', question: '', answer: '' });
    expect(b.ok ? '' : b.message).toBe('Fill in this block to show it on the page.');
  });

  it('refuses characters the page font cannot draw in any field', () => {
    const status = blockStatus({ id: 'x', kind: 'menu', brand: 'Shop', links: ['Home', 'caf\u00e9 \u4e2d'] });
    expect(status.ok).toBe(false);
  });
});

describe('newBlock', () => {
  it('makes a valid layout block for every palette item', () => {
    for (const item of PALETTE.flatMap((group) => group.items)) {
      const block = newBlock(item.kind);
      const status = blockStatus(block);
      const empty = !status.ok && status.empty;
      expect(status.ok || empty, `${item.kind}: ${status.ok ? '' : status.message}`).toBe(true);
    }
  });
});

describe('storing composites', () => {
  it('reads back every kind and rejects a composite of the wrong shape', () => {
    const blocks = COMPOSITE_KINDS.map((kind) => defaultComposite(`b-${kind}`, kind));
    const doc = { id: 'p', title: 't', heuristic: { kind: 'golden' as const }, blocks };
    expect(readDoc(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
    expect(isDocComposite({ id: 'x', kind: 'chart', title: 'T', bars: [{ label: 'A' }] })).toBe(false);
    expect(isDocComposite({ id: 'x', kind: 'list', style: 'starred', items: [] })).toBe(false);
    expect(isDocComposite({ id: 'x', kind: 'quote', text: 'a', cite: 4 })).toBe(false);
    expect(isDocComposite({ id: 'x', kind: 'quote', text: 'a' })).toBe(true);
  });
});

describe('compositeMarks', () => {
  const size = 16;
  const L = 24;

  it('draws every mark inside its box, and every text line where the part layout put it', () => {
    for (const kind of COMPOSITE_KINDS) {
      const block = compositeCandidate(defaultComposite(`b-${kind}`, kind)) as CompositeBlock;
      expect(check(block), kind).toEqual([]);
      for (const width of [200, 320, 640, 1200]) {
        const parts = partLayout(compositeParts(block), size, L, width);
        const height = Math.max(L, ...parts.map((p) => p.top + p.height));
        const marks = compositeMarks(block, size, L, width, height);
        expect(marks.length, `${kind} at ${width}`).toBeGreaterThan(0);
        for (const m of marks) {
          const where = `${kind} at ${width}: ${m.cls} ${m.left},${m.top} ${m.width}x${m.height}`;
          expect(m.left >= 0 && m.top >= 0 && m.left + m.width <= width + 1e-6 && m.top + m.height <= height + 1e-6, where).toBe(true);
        }
        const inner = parts.flatMap((p) => [p, ...(p.columns ?? []).flatMap((c) => c.boxes)]);
        const lines = inner.filter((p) => p.part.kind === 'lines' || p.part.kind === 'title').reduce((n, p) => n + p.starts.length, 0);
        expect(marks.filter((m) => m.cls.startsWith('lc-line')).length, `${kind} at ${width}`).toBe(lines);
      }
    }
  });

  it('draws one bar per value, scaled to the largest, with the value in its hover text', () => {
    const block = compositeCandidate(defaultComposite('c', 'chart')) as CompositeBlock & { kind: 'chart' };
    const marks = compositeMarks(block, size, L, 600, 600);
    const bars = marks.filter((m) => m.cls === 'lc-bar');
    expect(bars.map((b) => b.tip)).toEqual(block.bars.map((b) => `${b.label}: ${b.value}`));
    const tallest = bars.reduce((a, b) => (b.height > a.height ? b : a));
    expect(tallest.tip).toBe('Sat: 320');
  });
});

describe('website sample', () => {
  it('stores and reads back unchanged', () => {
    const doc = websiteDoc('p');
    expect(readDoc(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
  });
});
