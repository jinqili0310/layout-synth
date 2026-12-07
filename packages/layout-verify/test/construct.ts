/**
 * The all-alone layout L* of SPEC 8, built for tests: every block in a row of its own, headings in the
 * full lane, everything else in the text lane, images at the smallest baseline-snapped height the crop
 * band allows. It stands in for a solver so the feasibility argument can be checked.
 */
import { LIMITS, presetFor, type Preset, type Tier } from '../src/data';
import { createGrid, fillGrid } from '../src/checks/geometry';
import { expectedFontSize } from '../src/checks/structure';
import { breakLines, measureText, type MeasuredText } from '../src/text';
import { presetKey, type Block, type FrameRange, type Layout, type Page, type Row } from '../src/types';

function boxHeight(block: Block, measured: MeasuredText | undefined, width: number, tier: Tier, baseline: number): number {
  if (block.kind === 'image') {
    const an = block.aspect[0] ?? 1;
    const ad = block.aspect[1] ?? 1;
    const t = block.cropTolerance ?? LIMITS.image.cropToleranceDefault;
    const lower = Math.ceil((100 * ad * width) / (an * (100 + t)));
    return baseline * Math.ceil(lower / baseline);
  }
  const size = expectedFontSize(block, tier) ?? 0;
  const lineHeight = block.kind === 'heading' ? (tier.headingLineHeights[block.level - 1] ?? 0) : tier.textLineHeight;
  return measured ? breakLines(measured, size, width).lines * lineHeight : 0;
}

function aloneRow(block: Block, tier: Tier, preset: Preset): Row {
  const lane = block.kind === 'heading' ? 'full' : 'text';
  const { first, last } = tier.lanes[lane];
  const fontSize = expectedFontSize(block, tier);
  const grid = createGrid();
  const measured = block.kind === 'image' ? undefined : measureText(block.text);
  const height: number[][] = [];
  for (let w = tier.minWidth; w <= tier.maxWidth; w++) {
    fillGrid(grid, w, tier, preset.maxContentWidth);
    const h = boxHeight(block, measured, (grid.right[last] ?? 0) - (grid.left[first] ?? 0), tier, preset.baseline);
    if (height.at(-1)?.[1] !== h) height.push([w, h]);
  }
  const box = { block: block.id, col: first, span: last - first + 1, ...(fontSize === undefined ? {} : { fontSize }) };
  return { from: tier.minWidth, to: tier.maxWidth, lane, height, boxes: [box] };
}

export function constructAlone(page: Page): Layout {
  const preset = presetFor(presetKey(page.heuristic));
  const frames = preset.tiers.map((tier): FrameRange => ({
    from: tier.minWidth,
    to: tier.maxWidth,
    frame: {
      columns: tier.columns, margin: tier.margin, gutter: tier.gutter,
      rowGap: tier.rowGap, sectionGap: tier.sectionGap, baseline: preset.baseline,
    },
  }));
  const rows = page.blocks.flatMap((block) => preset.tiers.map((tier) => aloneRow(block, tier, preset)));
  return { format: 'layout/2', frames, rows };
}
