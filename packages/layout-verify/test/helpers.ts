import { readFileSync } from 'node:fs';
import { parseLayout, parsePage } from '../src/schema';
import type { Block, Box, FrameRange, Layout, Page, Row } from '../src/types';

export interface Fixture {
  page: Page;
  layout: Layout;
}

function readJson(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
}

/**
 * A fresh, schema-validated copy of the hand-made passing fixture (golden preset): one frame per tier and,
 * for each of its five rows, one instance per tier, in canonical order (row-major, tiers inside).
 */
export function loadBase(): Fixture {
  const page = parsePage(readJson('page.json'));
  const layout = parseLayout(readJson('layout.json'));
  if (!page.ok || !layout.ok) throw new Error('base fixture does not match the schemas');
  return { page: page.value, layout: layout.value };
}

export const BASE_TIERS = 3;

export function frameAt(layout: Layout, tier: number): FrameRange {
  const range = layout.frames[tier];
  if (!range) throw new Error(`no frame ${tier}`);
  return range;
}

/** Row `rowIndex` (top to bottom) of tier `tier` in the base fixture. */
export function rowAt(layout: Layout, tier: number, rowIndex: number): Row {
  const row = layout.rows[rowIndex * BASE_TIERS + tier];
  if (!row) throw new Error(`no row ${tier}/${rowIndex}`);
  return row;
}

export function boxAt(layout: Layout, tier: number, rowIndex: number, boxIndex: number): Box {
  const box = rowAt(layout, tier, rowIndex).boxes[boxIndex];
  if (!box) throw new Error(`no box ${tier}/${rowIndex}/${boxIndex}`);
  return box;
}

export function blockAt(page: Page, id: string): Block {
  const block = page.blocks.find((b) => b.id === id);
  if (!block) throw new Error(`no block ${id}`);
  return block;
}
