/**
 * Failing fixtures: each is the passing base fixture with one hand-made change that breaks exactly one
 * invariant. `expect` is the only violation code the verifier may report, with its block and first width.
 */
import { blockAt, boxAt, pieceAt, rowAt, type Fixture } from '../helpers';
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
    name: 'a piece without rows',
    expect: { code: 'layout.schema', from: 320 },
    apply: (f) => ({ page: f.page, layout: { ...f.layout, pieces: f.layout.pieces.map(({ rows: _rows, ...rest }) => rest) } }),
  },
  {
    name: 'a height step function that does not start at the piece',
    expect: { code: 'layout.format', block: 't1', from: 320 },
    apply: edit((f) => { rowAt(f.layout, 0, 1).height = [[321, 24]]; }),
  },
  {
    name: 'a gap between pieces',
    expect: { code: 'coverage.width', from: 1001 },
    apply: edit((f) => { pieceAt(f.layout, 1).to = 1000; }),
  },
  {
    name: 'two rows in the wrong order',
    expect: { code: 'coverage.blocks', block: 't1', from: 320 },
    apply: edit((f) => {
      const rows = pieceAt(f.layout, 0).rows;
      const [first, second] = [rowAt(f.layout, 0, 1), rowAt(f.layout, 0, 2)];
      rows[1] = second;
      rows[2] = first;
    }),
  },
  {
    name: 'a frame with the wrong gutter',
    expect: { code: 'frame', from: 1024 },
    apply: edit((f) => { pieceAt(f.layout, 2).frame.gutter = 24; }),
  },
  {
    name: 'a heading in the text lane',
    expect: { code: 'heading.row', block: 'h', from: 320 },
    apply: edit((f) => { rowAt(f.layout, 0, 0).lane = 'text'; }),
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
];
