/**
 * The all-alone layout L* of SPEC 8, built for tests: every block in a row of its own, headings, menu bars,
 * footers and un-resized dividers and banners in the full lane; in tiers of 8 or more columns every other block without a span in its default lane (3.7),
 * an image whose default is wide in the text lane at widths where it cannot fit the wide lane; everything else in the
 * text lane. Text and composites take their need, images the smallest baseline-snapped height the crop band allows,
 * all at the page's density. Each slanted image is alone in its row, so its slant is "bottom"; no box of L* reaches an
 * outer column with an image, so none bleeds. It stands in for a solver so the feasibility argument can be checked.
 */
import { LIMITS, imageCapAt, pageFontTables, presetFor, tiersAt, type LaneName, type PageFontTables, type Preset, type Tier } from '../src/data';
import { DEFAULT_LANE_COLUMNS, laneOfKind } from '../src/checks/defaults';
import { captionOf, createGrid, fillGrid, needOf, type Grid, type Need } from '../src/checks/geometry';
import { expectedFontSize } from '../src/checks/structure';
import { presetKey, type Block, type Box, type Composition, type FrameRange, type Layout, type Page, type Row } from '../src/types';

/** What L* reads from the page besides its blocks. */
interface PageStyle {
  fonts: PageFontTables;
  composition: Composition;
}

/** An image's smallest snapped picture height P at a box width (SPEC 8), without its caption. */
function pictureHeight(block: Block & { kind: 'image' }, width: number, baseline: number): number {
  const an = block.aspect[0] ?? 1;
  const ad = block.aspect[1] ?? 1;
  const t = block.cropTolerance ?? LIMITS.image.cropToleranceDefault;
  const lower = Math.ceil((100 * ad * width) / (an * (100 + t)));
  return baseline * Math.ceil(lower / baseline);
}

function boxHeight(block: Block, need: Need | undefined, width: number, tier: Tier, baseline: number): number {
  if (block.kind === 'image') return pictureHeight(block, width, baseline);
  const size = expectedFontSize(block, tier) ?? 0;
  const lineHeight = block.kind === 'heading' ? (tier.headingLineHeights[block.level - 1] ?? 0) : tier.textLineHeight;
  return need ? need(size, width, lineHeight, { columns: tier.columns, gutter: tier.gutter }).lines * lineHeight : 0;
}

/** The lane L* gives a block in a tier, before the per-width image fallback. */
function laneIn(block: Block, tier: Tier): LaneName {
  const resized = 'span' in block && block.span !== undefined;
  if (block.kind === 'heading' || block.kind === 'menu' || block.kind === 'footer') return 'full';
  if ((block.kind === 'divider' || block.kind === 'banner') && !resized) return 'full';
  if (tier.columns < DEFAULT_LANE_COLUMNS || resized) return 'text';
  return laneOfKind(block.kind);
}

/** Width of a box spanning the whole lane at w (the grid is filled for w). */
function laneWidth(grid: Grid, tier: Tier, lane: LaneName): number {
  const { first, last } = tier.lanes[lane];
  return (grid.right[last] ?? 0) - (grid.left[first] ?? 0);
}

/** Whether an image box `width` px wide at its smallest snapped height is within its band, cap and width bounds. */
function imageFits(block: Block, width: number, w: number, tier: Tier, baseline: number): boolean {
  if (block.kind !== 'image') return true;
  if (width < (block.minWidth ?? 0) || (block.maxWidth !== undefined && width > block.maxWidth)) return false;
  const h = pictureHeight(block, width, baseline);
  const t = block.cropTolerance ?? LIMITS.image.cropToleranceDefault;
  return h <= imageCapAt(w) && (100 - t) * (block.aspect[0] ?? 1) * h <= 100 * (block.aspect[1] ?? 1) * width;
}

/** The box of a block alone in a row spanning a lane; a slanted image there slants at its bottom (SPEC 5). */
function aloneBox(block: Block, tier: Tier, lane: LaneName, composition: Composition): Box {
  const { first, last } = tier.lanes[lane];
  const fontSize = expectedFontSize(block, tier);
  const slanted = block.kind === 'image' && tier.columns >= 8 && (block.slant ?? composition === 'daring');
  return {
    block: block.id, col: first, span: last - first + 1,
    ...(fontSize === undefined ? {} : { fontSize }), ...(slanted ? { slant: 'bottom' as const } : {}),
  };
}

/** Rows of one block in one tier: one per run of widths in the same lane. */
function aloneRows(block: Block, tier: Tier, preset: Preset, style: PageStyle): Row[] {
  const grid = createGrid();
  const need = needOf(block, style.fonts);
  const caption = captionOf(block, style.fonts);
  const rows: Row[] = [];
  for (let w = tier.minWidth; w <= tier.maxWidth; w++) {
    fillGrid(grid, w, tier, preset.maxContentWidth);
    let lane = laneIn(block, tier);
    if (lane === 'wide' && !imageFits(block, laneWidth(grid, tier, 'wide'), w, tier, preset.baseline)) lane = 'text';
    const width = laneWidth(grid, tier, lane);
    const h = boxHeight(block, need, width, tier, preset.baseline) + (caption?.(tier.textSize, width).lines ?? 0) * tier.textLineHeight;
    const row = rows.at(-1);
    if (row && row.lane === lane) {
      row.to = w;
      if (row.height.at(-1)?.[1] !== h) row.height.push([w, h]);
      continue;
    }
    rows.push({ from: w, to: w, lane, height: [[w, h]], boxes: [aloneBox(block, tier, lane, style.composition)] });
  }
  return rows;
}

export function constructAlone(page: Page): Layout {
  const preset = presetFor(presetKey(page.heuristic));
  const tiers = tiersAt(preset, page.density, page.spacing);
  const frames = tiers.map((tier): FrameRange => ({
    from: tier.minWidth,
    to: tier.maxWidth,
    frame: {
      columns: tier.columns, margin: tier.margin, gutter: tier.gutter,
      rowGap: tier.rowGap, sectionGap: tier.sectionGap, baseline: preset.baseline,
    },
  }));
  const style = { fonts: pageFontTables(page.fonts), composition: page.composition ?? 'calm' };
  const rows = page.blocks.flatMap((block) => tiers.flatMap((tier) => aloneRows(block, tier, preset, style)));
  return { format: 'layout/2', frames, rows };
}
