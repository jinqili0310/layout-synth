/**
 * Where each box of a layout/2 goes at one viewport width (SPEC 5.1): x and width from the column edges, y from
 * the row heights and gaps. The renderer draws exactly these numbers; nothing about the content layout is left
 * to CSS.
 */
import { countLines, evaluateLayout, insetOf, frameAt, frameRecord, measureText, pageFonts, placeRow, presetFor, type Block, type Box, type FontData, type LaneName, type Layout, type LayoutPage, type MeasuredText, type PartGrid, type WidthFrame } from '@layout-synth/layout';

/** What picks the frame: the page's heuristic, spacing density and per-role spacing steps (SPEC 2.1); its fonts measure captions. */
export type PageStyle = Pick<LayoutPage, 'heuristic' | 'density' | 'spacing' | 'fonts'>;

export interface PlacedBox {
  id: string;
  kind: Block['kind'];
  x: number;
  y: number;
  width: number;
  height: number;
  /** Text and heading boxes only. */
  fontSize?: number;
  lineHeight?: number;
  /** First column and column count the solver gave the box (a ratio row's boxes keep their nominal columns). */
  col: number;
  span: number;
  /** The lane of the box's row (SPEC 3.3). */
  lane: LaneName;
  /** The row is centred (SPEC 5.1): content starts floorDiv(H - need, 2) below the box's top. */
  centre?: true;
  /** Image boxes (SPEC 5.1): the drawn rect, wider than the box when it bleeds, and the slanted side. */
  drawn?: { x: number; width: number };
  slant?: NonNullable<Box['slant']>;
  /** Captioned image boxes (SPEC 5.1): the caption's lines fill the bottom `height` of the box, under the picture. */
  caption?: { height: number; fontSize: number; lineHeight: number };
  /** A footer's grid: the tier's columns and gutter, where its columns go (SPEC 2.5 "Columns"). */
  grid?: PartGrid;
  /** Moving banners: the tier's inset (SPEC 3.8), the track's distance from each end of the strip. */
  inset?: number;
}

/** A row as the grid overlay draws it: its band, the gap above it, its lane and its ratio split. */
export interface PlacedRow {
  y: number;
  height: number;
  /** The gap above the row (0 for the first) and whether it is a section gap (the row opens a section, SPEC 3.4). */
  gap: number;
  section: boolean;
  lane: LaneName;
  split: number | undefined;
}

export interface Placement {
  w: number;
  frame: WidthFrame;
  boxes: PlacedBox[];
  /** Height of the laid-out content (top of the first row to the bottom of the last). */
  height: number;
  rows: number;
  bands: PlacedRow[];
}

function lineHeightOf(block: Block | undefined, frame: WidthFrame): number | undefined {
  if (!block || block.kind === 'image') return undefined;
  if (block.kind !== 'heading') return frame.tier.textLineHeight;
  return frame.tier.headingLineHeights[block.level - 1] ?? frame.tier.textLineHeight;
}

/**
 * The frame at w, checked against the layout's own frame record there: the canvas, its grid overlay and the
 * downloaded page all draw from this one object, so they cannot drift from what the solver laid out.
 */
export function layoutFrame(layout: Layout, style: PageStyle, w: number): WidthFrame {
  const frame = frameAt(presetFor(style.heuristic, style.density, style.spacing), w);
  const recorded = layout.frames.find((f) => f.from <= w && w <= f.to)?.frame;
  const own = frameRecord(frame);
  if (recorded && (Object.keys(own) as (keyof typeof own)[]).some((key) => own[key] !== recorded[key])) {
    throw new Error(`the layout's frame at ${w} px is not the page's (SPEC 6.3)`);
  }
  return frame;
}

/** An image box's drawn rect (`[x - m*left, x + W + m*right)`) and slant, as SPEC 5.1 draws them. */
function decorate(placed: PlacedBox, box: Box, m: number): void {
  if (box.bleed !== undefined) {
    const left = box.bleed === 'right' ? 0 : m;
    const right = box.bleed === 'left' ? 0 : m;
    placed.drawn = { x: placed.x - left, width: placed.width + left + right };
  }
  if (box.slant !== undefined) placed.slant = box.slant;
}

const measured = new WeakMap<Block, { font: FontData; text: MeasuredText }>();

/** A captioned image's caption at the frame's text size, broken at the box width W (SPEC 5.1). */
function captionOf(block: Block | undefined, frame: WidthFrame, width: number, font: FontData): PlacedBox['caption'] {
  if (block?.kind !== 'image' || block.caption === undefined) return undefined;
  let hit = measured.get(block);
  if (hit?.font !== font) {
    hit = { font, text: measureText(block.caption, font) };
    measured.set(block, hit);
  }
  const { textSize, textLineHeight } = frame.tier;
  return { height: countLines(hit.text, textSize, width).lines * textLineHeight, fontSize: textSize, lineHeight: textLineHeight };
}

/** The picture's height P = H - c: the box less its caption (SPEC 5.1). */
export function pictureHeight(box: PlacedBox): number {
  return box.height - (box.caption?.height ?? 0);
}

/** The clip-path of a slanted picture inside its drawn rect (SPEC 5.1), depth floorDiv(min(W', P), 6). */
export function slantClip(box: PlacedBox): string | undefined {
  if (box.slant === undefined) return undefined;
  const w = box.drawn?.width ?? box.width;
  const h = pictureHeight(box);
  const d = Math.floor(Math.min(w, h) / 6);
  const points = box.slant === 'left' ? [[d, 0], [w, 0], [w, h], [0, h]]
    : box.slant === 'right' ? [[0, 0], [w, 0], [w - d, h], [0, h]]
    : [[0, 0], [w, 0], [w, h - d], [0, h]];
  return `polygon(${points.map(([x, y]) => `${x}px ${y}px`).join(', ')})`;
}

/** Where an image box's picture is drawn: its bleed rect when it bleeds, else the box, less its caption. */
export function drawnRect(box: PlacedBox): { left: number; top: number; width: number; height: number } {
  return { left: box.drawn?.x ?? box.x, top: box.y, width: box.drawn?.width ?? box.width, height: pictureHeight(box) };
}

/** Offset of a text box's lines in a centred row (SPEC 5.1). */
export function centreOffset(box: PlacedBox, lines: number): number {
  if (!box.centre) return 0;
  return Math.max(0, Math.floor((box.height - lines * (box.lineHeight ?? box.fontSize ?? 16)) / 2));
}

const SECTION_OPENERS: ReadonlySet<Block['kind']> = new Set(['heading', 'menu', 'footer']);

/** Row r opens a section (SPEC 3.4): its first box is a heading, menu bar or footer, or the row before holds a menu bar. */
function opensSection(rows: ReturnType<typeof evaluateLayout>['rows'], r: number, blocks: ReadonlyMap<string, Block>): boolean {
  if (r === 0) return false;
  const first = blocks.get(rows[r]?.boxes[0]?.block ?? '')?.kind;
  if (first !== undefined && SECTION_OPENERS.has(first)) return true;
  return rows[r - 1]?.boxes.some((box) => blocks.get(box.block)?.kind === 'menu') === true;
}

export function placeLayout(layout: Layout, blocks: ReadonlyMap<string, Block>, style: PageStyle, w: number): Placement {
  const frame = layoutFrame(layout, style, w);
  const font = pageFonts(style.fonts).body;
  const { rows } = evaluateLayout(layout, w);
  const boxes: PlacedBox[] = [];
  const bands: PlacedRow[] = [];
  let y = 0;
  rows.forEach((row, r) => {
    const section = opensSection(rows, r, blocks);
    const gap = r === 0 ? 0 : section ? frame.tier.sectionGap : frame.tier.rowGap;
    y += gap;
    bands.push({ y, height: row.height, gap, section, lane: row.lane, split: row.split });
    const spots = placeRow(frame, row);
    row.boxes.forEach((box, i) => {
      const block = blocks.get(box.block);
      const { x, width } = spots[i] ?? { x: 0, width: 0 };
      const placed: PlacedBox = { id: box.block, kind: block?.kind ?? 'text', x, y, width, height: row.height, col: box.col, span: box.span, lane: row.lane };
      const lineHeight = lineHeightOf(block, frame);
      if (box.fontSize !== undefined) placed.fontSize = box.fontSize;
      if (lineHeight !== undefined) placed.lineHeight = lineHeight;
      if (row.align === 'centre') placed.centre = true;
      decorate(placed, box, frame.tier.margin);
      const caption = captionOf(block, frame, width, font);
      if (caption) placed.caption = caption;
      if (block?.kind === 'footer') placed.grid = { columns: frame.tier.columns, gutter: frame.tier.gutter };
      if (block?.kind === 'banner') placed.inset = insetOf(frame.tier.columns, frame.preset.spacingScale);
      boxes.push(placed);
    });
    y += row.height;
  });
  return { w, frame, boxes, height: y, rows: rows.length, bands };
}

/** The boxes that overlap the vertical range [top, bottom] (boxes are in top-to-bottom order). */
export function boxesInView(boxes: readonly PlacedBox[], top: number, bottom: number): PlacedBox[] {
  let lo = 0;
  let hi = boxes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const box = boxes[mid];
    if (box && box.y + box.height < top) lo = mid + 1;
    else hi = mid;
  }
  const out: PlacedBox[] = [];
  for (let i = lo; i < boxes.length; i++) {
    const box = boxes[i];
    if (!box || box.y > bottom) break;
    out.push(box);
  }
  return out;
}
