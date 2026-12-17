/**
 * Failing fixtures: each is the passing base fixture with one hand-made change that breaks exactly one
 * invariant. `expect` is the only violation code the verifier may report, with its block and first width.
 */
import { blockAt, boxAt, frameAt, rowAt, type Fixture } from '../helpers';
import type { ViolationCode } from '../../src/types';

export interface Variant {
  name: string;
  expect: { code: ViolationCode; block?: string; from: number };
  apply: (f: Fixture) => { page: unknown; layout: unknown };
}

function edit(change: (f: Fixture) => void): (f: Fixture) => Fixture {
  return (f) => {
    change(f);
    return f;
  };
}

function setBlock(f: Fixture, id: string, fields: Record<string, unknown>): void {
  Object.assign(blockAt(f.page, id), fields);
}

export const VARIANTS: Variant[] = [
  {
    name: 'a block of an unknown kind',
    expect: { code: 'input.schema', from: 320 },
    apply: (f) => ({ page: { ...f.page, blocks: f.page.blocks.map((b) => (b.id === 'i1' ? { ...b, kind: 'video' } : b)) }, layout: f.layout }),
  },
  {
    name: 'a portrait image that cannot be cropped to square within its tolerance',
    expect: { code: 'input.limit', block: 'i1', from: 320 },
    apply: edit((f) => setBlock(f, 'i1', { aspect: [3, 4], cropTolerance: 15 })),
  },
  {
    name: 'row instances without a width interval',
    expect: { code: 'layout.schema', from: 320 },
    apply: (f) => ({ page: f.page, layout: { ...f.layout, rows: f.layout.rows.map(({ from: _from, ...rest }) => rest) } }),
  },
  {
    name: 'a height step function that does not start at its row',
    expect: { code: 'layout.format', block: 't1', from: 320 },
    apply: edit((f) => { rowAt(f.layout, 0, 1).height = [[321, 24]]; }),
  },
  {
    name: 'rows out of block order',
    expect: { code: 'layout.format', block: 't1', from: 320 },
    apply: edit((f) => {
      const [first, second] = [rowAt(f.layout, 0, 1), rowAt(f.layout, 0, 2)];
      f.layout.rows[3] = second;
      f.layout.rows[6] = first;
    }),
  },
  {
    name: 'two instances of one block that overlap',
    expect: { code: 'layout.format', block: 'i1', from: 560 },
    apply: edit((f) => { rowAt(f.layout, 0, 3).to = 600; }),
  },
  {
    name: 'a row that should be joined to the one before it',
    expect: { code: 'layout.format', block: 'i1', from: 2000 },
    apply: edit((f) => {
      const row = rowAt(f.layout, 2, 3);
      f.layout.rows.splice(12, 0, { ...structuredClone(row), from: 2000, height: [[2000, 240]] });
      row.to = 1999;
    }),
  },
  {
    name: 'a gap between frames',
    expect: { code: 'coverage.width', from: 1001 },
    apply: edit((f) => { frameAt(f.layout, 1).to = 1000; }),
  },
  {
    name: 'two boxes in the wrong order',
    expect: { code: 'coverage.blocks', block: 'tA', from: 320 },
    apply: edit((f) => {
      for (const tier of [0, 1, 2]) {
        const [left, right] = [boxAt(f.layout, tier, 2, 0), boxAt(f.layout, tier, 2, 1)];
        [left.block, right.block] = [right.block, left.block];
      }
    }),
  },
  {
    name: 'a missing row instance',
    expect: { code: 'coverage.blocks', block: 'tA', from: 560 },
    apply: edit((f) => { f.layout.rows.splice(7, 1); }),
  },
  {
    name: 'a row instance that ends early, leaving its block uncovered at some widths',
    expect: { code: 'coverage.blocks', block: 'i1', from: 2001 },
    apply: edit((f) => { rowAt(f.layout, 2, 3).to = 2000; }),
  },
  {
    name: 'two instances covering the same block at the same widths',
    expect: { code: 'coverage.blocks', block: 'i1', from: 320 },
    apply: edit((f) => {
      f.layout.rows.splice(9, 0, { from: 320, to: 559, lane: 'text', height: [[320, 24]], boxes: [{ block: 'tB', col: 0, span: 4, fontSize: 16 }] });
    }),
  },
  {
    name: 'a frame with the wrong gutter',
    expect: { code: 'frame', from: 1024 },
    apply: edit((f) => { frameAt(f.layout, 2).frame.gutter = 24; }),
  },
  {
    name: 'a phone frame whose margin is below the inset (SPEC 3.8)',
    expect: { code: 'inset', from: 320 },
    apply: edit((f) => { frameAt(f.layout, 0).frame.margin = 12; }),
  },
  {
    name: 'a heading in the text lane',
    expect: { code: 'heading.row', block: 'h', from: 320 },
    apply: edit((f) => { rowAt(f.layout, 0, 0).lane = 'text'; }),
  },
  {
    name: 'a menu bar in the text lane',
    expect: { code: 'alone.row', block: 'm', from: 320 },
    apply: edit((f) => {
      f.page.blocks.push({ id: 'm', kind: 'menu', brand: 'Acme', links: [] });
      const lanes: [number, number, number][] = [[320, 0, 4], [560, 2, 4], [1024, 3, 6]];
      for (const [from, col, span] of lanes) {
        const to = f.layout.frames.find((r) => r.from === from)?.to ?? from;
        f.layout.rows.push({ from, to, lane: 'text', height: [[from, 48]], boxes: [{ block: 'm', col, span, fontSize: 16 }] });
      }
    }),
  },
  {
    name: 'a lone text with no span in the wide lane of an 8-column tier',
    expect: { code: 'default.lane', block: 't1', from: 560 },
    apply: edit((f) => {
      rowAt(f.layout, 1, 1).lane = 'wide';
      Object.assign(boxAt(f.layout, 1, 1, 0), { col: 1, span: 6 });
    }),
  },
  {
    name: 'an image with no span in the text lane where it fits the wide lane',
    expect: { code: 'default.lane', block: 'i1', from: 560 },
    apply: edit((f) => { delete (blockAt(f.page, 'i1') as { span?: number }).span; }),
  },
  {
    name: 'a row that leaves a lane column uncovered',
    expect: { code: 'fill.lane', block: 'i1', from: 1024 },
    apply: edit((f) => { boxAt(f.layout, 2, 3, 0).span = 5; }),
  },
  {
    name: 'two boxes sharing a column',
    expect: { code: 'overlap', block: 'i3', from: 1024 },
    apply: edit((f) => {
      Object.assign(boxAt(f.layout, 2, 4, 0), { col: 0, span: 7 });
      Object.assign(boxAt(f.layout, 2, 4, 1), { col: 5, span: 7 });
      rowAt(f.layout, 2, 4).height = [[1024, 280]];
    }),
  },
  {
    name: 'a box past the last column',
    expect: { code: 'align.column', block: 'i3', from: 1024 },
    apply: edit((f) => { boxAt(f.layout, 2, 4, 1).span = 7; }),
  },
  {
    name: 'a row height off the baseline grid',
    expect: { code: 'align.baseline', block: 't1', from: 320 },
    apply: edit((f) => { rowAt(f.layout, 0, 1).height = [[320, 25]]; }),
  },
  {
    name: 'a text box shorter than its lines',
    expect: { code: 'clip.text', block: 't1', from: 320 },
    apply: edit((f) => { rowAt(f.layout, 0, 1).height = [[320, 16]]; }),
  },
  {
    name: 'a word wider than its one-column box',
    expect: { code: 'clip.word', block: 'tA', from: 320 },
    apply: edit((f) => setBlock(f, 'tA', { text: 'Wonderfulness' })),
  },
  {
    name: 'an image cropped beyond its tolerance',
    expect: { code: 'clip.crop', block: 'i1', from: 320 },
    apply: edit((f) => setBlock(f, 'i1', { aspect: [4, 1], cropTolerance: 10 })),
  },
  {
    name: 'a box narrower than its minWidth',
    expect: { code: 'clip.width', block: 'tA', from: 320 },
    apply: edit((f) => setBlock(f, 'tA', { minWidth: 100 })),
  },
  {
    name: 'a text box with more than a line of empty space',
    expect: { code: 'dead.slack', block: 't1', from: 320 },
    apply: edit((f) => { rowAt(f.layout, 0, 1).height = [[320, 56]]; }),
  },
  {
    name: 'a font size off the type scale',
    expect: { code: 'snap.font', block: 't1', from: 320 },
    apply: edit((f) => { boxAt(f.layout, 0, 1, 0).fontSize = 17; }),
  },
  {
    name: 'an image taller than a landscape phone',
    expect: { code: 'cap.image', block: 'i1', from: 568 },
    apply: edit((f) => {
      const row = rowAt(f.layout, 1, 3);
      row.lane = 'full';
      row.height = [[560, 320]];
      Object.assign(boxAt(f.layout, 1, 3, 0), { col: 0, span: 8 });
    }),
  },
  {
    name: 'a split on a row of a 4-column tier',
    expect: { code: 'ratio.split', block: 'tA', from: 320 },
    apply: edit((f) => { rowAt(f.layout, 0, 2).split = -1; }),
  },
  {
    name: 'a split row at 8 columns whose boxes are not on its nominal columns',
    expect: { code: 'ratio.split', block: 'tA', from: 560 },
    apply: edit((f) => {
      Object.assign(boxAt(f.layout, 1, 2, 0), { col: 1, span: 3 });
      Object.assign(boxAt(f.layout, 1, 2, 1), { col: 4, span: 3 });
    }),
  },
  {
    name: 'a split row of three boxes at 12 columns',
    expect: { code: 'ratio.split', block: 't1', from: 1024 },
    apply: edit((f) => {
      const row = rowAt(f.layout, 2, 1);
      row.split = -1;
      row.boxes = [{ block: 't1', col: 3, span: 2, fontSize: 16 }, { block: 'tA', col: 5, span: 2, fontSize: 16 }, { block: 'tB', col: 7, span: 2, fontSize: 16 }];
      f.layout.rows.splice(8, 1);
    }),
  },
  {
    name: 'a text box beside buttons, whose label sits half a line lower',
    expect: { code: 'align.firstBaseline', block: 'tB', from: 320 },
    apply: edit((f) => {
      f.page.blocks = f.page.blocks.map((b) => (b.id === 'tB' ? { id: 'tB', kind: 'buttons', labels: ['Go'] } : b));
      for (let tier = 0; tier < 3; tier++) rowAt(f.layout, tier, 2).height = [[rowAt(f.layout, tier, 2).from, 48]];
    }),
  },
  {
    name: 'two big numbers in a run, one column and three wide on a phone',
    expect: { code: 'run.span', block: 'i3', from: 320 },
    apply: edit((f) => {
      f.page.blocks = f.page.blocks.map((b) => (b.id === 'i2' || b.id === 'i3' ? { id: b.id, kind: 'number', value: '9', label: 'x' } : b));
      for (let tier = 0; tier < 3; tier++) {
        const row = rowAt(f.layout, tier, 4);
        row.height = [[row.from, 72]];
        for (const box of row.boxes) box.fontSize = 16;
      }
      Object.assign(boxAt(f.layout, 0, 4, 0), { span: 1 });
      Object.assign(boxAt(f.layout, 0, 4, 1), { col: 1, span: 3 });
    }),
  },
  {
    name: 'a 2 + 4 column row at 8 columns, whose widths are not a power of the ratio',
    expect: { code: 'ratio.siblings', block: 'tB', from: 560 },
    apply: edit((f) => { delete rowAt(f.layout, 1, 2).split; }),
  },
  {
    name: 'a centred row in the 4-column tier',
    expect: { code: 'align.centre', block: 'tA', from: 320 },
    apply: edit((f) => {
      f.page.blocks = f.page.blocks.map((b) => (b.id === 'tB' ? { id: 'tB', kind: 'buttons', labels: ['Go'], beside: true } : b));
      for (let tier = 0; tier < 3; tier++) Object.assign(rowAt(f.layout, tier, 2), { align: 'centre', height: [[rowAt(f.layout, tier, 2).from, 48]] });
    }),
  },
  {
    name: 'a centred row that fits drawn from the top',
    expect: { code: 'align.needless', block: 'tA', from: 560 },
    apply: edit((f) => {
      setBlock(f, 'tB', { beside: true });
      rowAt(f.layout, 1, 2).align = 'centre';
    }),
  },
  {
    name: 'a centred row of two text boxes with more than a line of space each',
    expect: { code: 'dead.centre', block: 'tA', from: 560 },
    apply: edit((f) => {
      setBlock(f, 'tB', { beside: true });
      Object.assign(rowAt(f.layout, 1, 2), { align: 'centre', height: [[560, 56]] });
    }),
  },
  {
    name: 'a bleeding image at the left edge without its bleed',
    expect: { code: 'image.bleed', block: 'i2', from: 560 },
    apply: edit((f) => setBlock(f, 'i2', { bleed: true })),
  },
  {
    name: 'a slanted image beside another without its slant',
    expect: { code: 'image.slant', block: 'i3', from: 560 },
    apply: edit((f) => setBlock(f, 'i3', { slant: true })),
  },
];
