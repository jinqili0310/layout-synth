/** The verifier: checks a layout against a page at every width (SPEC 6). */
import { MAX_WIDTH, MIN_WIDTH, imageCapAt, presetFor, tierAt, tierWithColumns, type Preset, type Tier } from './data';
import { checkFormat } from './checks/format';
import { checkPageLimits } from './checks/input';
import { checkRowAt, createGrid, fillGrid, rowState, type RowState } from './checks/geometry';
import { pieceFacts, type Finding, type PieceFacts } from './checks/structure';
import { Collector, buildReport } from './report';
import { parseLayout, parsePage } from './schema';
import { presetKey, type Block, type Frame, type Layout, type Page, type Piece, type Report, type Violation } from './types';

export interface VerifyOptions {
  /** Most violations listed in the report (default 1000); counts are always complete. */
  maxViolations?: number;
}

interface PieceState {
  piece: Piece;
  tier: Tier | undefined;
  facts: PieceFacts;
  rows: RowState[];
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

function preparePiece(piece: Piece, preset: Preset, blocks: Map<string, Block>, order: string[]): PieceState {
  const tier = tierWithColumns(preset, piece.frame.columns);
  if (!tier) return { piece, tier, facts: { coverage: [], structure: [], rowOk: [] }, rows: [] };
  const facts = pieceFacts(piece, tier, blocks, order);
  const rows = piece.rows.map((row, i) => rowState(row, facts.rowOk[i] ?? false, tier, blocks));
  return { piece, tier, facts, rows };
}

function checkPieceRanges(layout: Layout, collector: Collector): void {
  for (const piece of layout.pieces) {
    if (piece.from > piece.to || piece.from < MIN_WIDTH || piece.to > MAX_WIDTH) {
      collector.addRange({ code: 'coverage.width', from: piece.from, to: piece.to, details: `piece ${piece.from}-${piece.to} is empty or outside ${MIN_WIDTH}-${MAX_WIDTH}` });
    }
  }
}

function emitAll(collector: Collector, findings: Finding[], w: number): void {
  for (const f of findings) collector.add(f.code, f.block, w, f.details);
}

function checkWidth(w: number, states: PieceState[], preset: Preset, collector: Collector): void {
  const owners = states.filter((s) => s.piece.from <= w && w <= s.piece.to);
  const owner = owners[0];
  if (!owner) return collector.add('coverage.width', undefined, w, `no piece covers width ${w}`);
  if (owners.length > 1) collector.add('coverage.width', undefined, w, `${owners.length} pieces cover width ${w}`);
  emitAll(collector, owner.facts.coverage, w);
  const tier = tierAt(preset, w);
  const diff = frameDiff(owner.piece.frame, tier, preset);
  if (diff !== undefined) return collector.add('frame', undefined, w, diff);
  emitAll(collector, owner.facts.structure, w);
  const grid = createGrid();
  fillGrid(grid, w, tier, preset.maxContentWidth);
  const ctx = { w, grid, baseline: preset.baseline, cap: imageCapAt(w) };
  const emit = (code: Violation['code'], block: string | undefined, details: string) => collector.add(code, block, w, details);
  for (const row of owner.rows) if (row.ok) checkRowAt(row, ctx, emit);
}

function verifyLayout(page: Page, layout: Layout): Violation[] {
  const blocks = new Map(page.blocks.map((b) => [b.id, b]));
  const format = checkFormat(layout, blocks);
  if (format.length > 0) return format;
  const preset = presetFor(presetKey(page.heuristic));
  const order = page.blocks.map((b) => b.id);
  const states = layout.pieces.map((piece) => preparePiece(piece, preset, blocks, order));
  const collector = new Collector();
  checkPieceRanges(layout, collector);
  for (let w = MIN_WIDTH; w <= MAX_WIDTH; w++) checkWidth(w, states, preset, collector);
  return collector.violations();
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
