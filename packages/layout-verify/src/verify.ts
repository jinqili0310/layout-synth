/** The verifier: checks a layout against a page at every width (SPEC 6). */
import { MAX_WIDTH, MIN_WIDTH, imageCapAt, pageFontTables, presetFor, tierIn, tiersAt, type PageFontTables, type Preset, type Tier } from './data';
import { checkFormat } from './checks/format';
import { insetProblems } from './inset';
import { checkPageLimits } from './checks/input';
import { checkRowAt, createGrid, fillGrid, rowState, type RowState } from './checks/geometry';
import { checkRuns, pageRuns } from './checks/runs';
import { checkOrder, rowFacts, type Finding, type RowFacts } from './checks/structure';
import { Collector, buildReport } from './report';
import { parseLayout, parsePage } from './schema';
import { presetKey, type Block, type Composition, type Frame, type Layout, type Page, type Report, type Row, type Violation } from './types';

export interface VerifyOptions {
  /** Most violations listed in the report (default 1000); counts are always complete. */
  maxViolations?: number;
}

/** A row instance's structural facts and per-width state in one tier, built the first time they are needed. */
interface TierState {
  facts: RowFacts;
  state: RowState;
}

interface Instance {
  row: Row;
  tiers: (TierState | undefined)[];
}

/** The row instances present at the current width, in array order (SPEC 5), and their coverage findings. */
interface Sweep {
  instances: Instance[];
  changes: Uint8Array;
  active: Instance[];
  coverage: Finding[];
  /** run.span findings of the active rows: checked only where the frame is right. */
  runs: Finding[];
}

interface Context {
  layout: Layout;
  preset: Preset;
  /** The tiers at the page's density and spacing: the frames are checked against them (SPEC 3.1, 3.5). */
  tiers: Tier[];
  blocks: Map<string, Block>;
  /** The page's fonts: every text is measured in its own (SPEC 2.7). */
  fonts: PageFontTables;
  /** The page's composition (SPEC 2.8), calm when absent. */
  composition: Composition;
  order: string[];
  /** The page's runs of matching surfaces (SPEC 3.7). */
  runs: string[][];
  collector: Collector;
}

function whole(code: Violation['code'], details: string): Violation {
  return { code, from: MIN_WIDTH, to: MAX_WIDTH, details };
}

const FRAME_KEYS: readonly (keyof Frame)[] = ['columns', 'margin', 'gutter', 'rowGap', 'sectionGap', 'baseline'];

function frameDiff(frame: Frame, tier: Tier, preset: Preset): string | undefined {
  const expected: Frame = {
    columns: tier.columns, margin: tier.margin, gutter: tier.gutter,
    rowGap: tier.rowGap, sectionGap: tier.sectionGap, baseline: preset.baseline,
  };
  const wrong = FRAME_KEYS.filter((key) => frame[key] !== expected[key]);
  return wrong.length === 0 ? undefined : wrong.map((key) => `${key} ${frame[key]}, expected ${expected[key]}`).join('; ');
}

function checkRanges(layout: Layout, collector: Collector): void {
  const ranges = [...layout.frames.map((f) => ({ ...f, what: 'frame' })), ...layout.rows.map((r) => ({ ...r, what: 'row' }))];
  for (const { from, to, what } of ranges) {
    if (from > to || from < MIN_WIDTH || to > MAX_WIDTH) {
      collector.addRange({ code: 'coverage.width', from, to, details: `${what} ${from}-${to} is empty or outside ${MIN_WIDTH}-${MAX_WIDTH}` });
    }
  }
}

function createSweep(rows: Row[]): Sweep {
  const changes = new Uint8Array(MAX_WIDTH + 2);
  for (const row of rows) {
    changes[Math.min(Math.max(row.from, MIN_WIDTH), MAX_WIDTH + 1)] = 1;
    changes[Math.min(Math.max(row.to + 1, MIN_WIDTH), MAX_WIDTH + 1)] = 1;
  }
  return { instances: rows.map((row) => ({ row, tiers: [] })), changes, active: [], coverage: [], runs: [] };
}

/** Recomputes the rows present at w and their coverage, only at widths where some row starts or ends. */
function advance(sweep: Sweep, w: number, ctx: Context): void {
  if (w !== MIN_WIDTH && sweep.changes[w] !== 1) return;
  sweep.active = sweep.instances.filter((i) => i.row.from <= w && w <= i.row.to);
  const rows = sweep.active.map((i) => i.row);
  sweep.coverage = checkOrder(rows, ctx.order);
  sweep.runs = checkRuns(ctx.runs, rows);
}

function tierState(instance: Instance, index: number, tier: Tier, ctx: Context, powers: readonly number[]): TierState {
  const existing = instance.tiers[index];
  if (existing) return existing;
  const facts = rowFacts(instance.row, tier, { blocks: ctx.blocks, powers, composition: ctx.composition });
  const created = { facts, state: rowState(instance.row, facts.ok, tier, ctx.blocks, ctx.fonts) };
  instance.tiers[index] = created;
  return created;
}

function emitAll(collector: Collector, findings: Finding[], w: number): void {
  for (const f of findings) collector.add(f.code, f.block, w, f.details);
}

function checkWidth(w: number, sweep: Sweep, ctx: Context): void {
  const { collector, preset } = ctx;
  advance(sweep, w, ctx);
  emitAll(collector, sweep.coverage, w);
  const owners = ctx.layout.frames.filter((f) => f.from <= w && w <= f.to);
  const owner = owners[0];
  if (!owner) return collector.add('coverage.width', undefined, w, `no frame covers width ${w}`);
  if (owners.length > 1) collector.add('coverage.width', undefined, w, `${owners.length} frames cover width ${w}`);
  const tight = insetProblems(owner.frame, preset.spacingScale);
  if (tight.length > 0) return tight.forEach((problem) => collector.add('inset', undefined, w, problem));
  const tier = tierIn(ctx.tiers, w);
  const diff = frameDiff(owner.frame, tier, preset);
  if (diff !== undefined) return collector.add('frame', undefined, w, diff);
  const index = ctx.tiers.indexOf(tier);
  const grid = createGrid();
  fillGrid(grid, w, tier, preset.maxContentWidth);
  const width = { w, tier, powers: preset.powers, grid, baseline: preset.baseline, cap: imageCapAt(w) };
  const emit = (code: Violation['code'], block: string | undefined, details: string) => collector.add(code, block, w, details);
  emitAll(collector, sweep.runs, w);
  for (const instance of sweep.active) {
    const { facts, state } = tierState(instance, index, tier, ctx, preset.powers);
    emitAll(collector, facts.structure, w);
    if (facts.ok) checkRowAt(state, width, emit);
  }
}

function verifyLayout(page: Page, layout: Layout): Violation[] {
  const blocks = new Map(page.blocks.map((b) => [b.id, b]));
  const order = page.blocks.map((b) => b.id);
  const format = checkFormat(layout, blocks, order);
  if (format.length > 0) return format;
  const preset = presetFor(presetKey(page.heuristic));
  const tiers = tiersAt(preset, page.density, page.spacing);
  const fonts = pageFontTables(page.fonts);
  const composition = page.composition ?? 'calm';
  const ctx: Context = { layout, preset, tiers, blocks, fonts, composition, order, runs: pageRuns(page.blocks), collector: new Collector() };
  checkRanges(layout, ctx.collector);
  const sweep = createSweep(layout.rows);
  for (let w = MIN_WIDTH; w <= MAX_WIDTH; w++) checkWidth(w, sweep, ctx);
  return ctx.collector.violations();
}

export function verify(page: unknown, layout: unknown, options: VerifyOptions = {}): Report {
  const max = options.maxViolations;
  const parsedPage = parsePage(page);
  if (!parsedPage.ok) return buildReport([whole('input.schema', `page ${parsedPage.message}`)], max);
  const limits = checkPageLimits(parsedPage.value);
  if (limits.length > 0) return buildReport(limits, max);
  const parsedLayout = parseLayout(layout);
  if (!parsedLayout.ok) return buildReport([whole('layout.schema', `layout ${parsedLayout.message}`)], max);
  return buildReport(verifyLayout(parsedPage.value, parsedLayout.value), max);
}
