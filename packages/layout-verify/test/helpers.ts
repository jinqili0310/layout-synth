import { readFileSync } from 'node:fs';
import { parseLayout, parsePage } from '../src/schema';
import type { Block, Box, Layout, Page, Piece, Row } from '../src/types';

export interface Fixture {
  page: Page;
  layout: Layout;
}

function readJson(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
}

/** A fresh, schema-validated copy of the hand-made passing fixture (golden preset, three pieces). */
export function loadBase(): Fixture {
  const page = parsePage(readJson('page.json'));
  const layout = parseLayout(readJson('layout.json'));
  if (!page.ok || !layout.ok) throw new Error('base fixture does not match the schemas');
  return { page: page.value, layout: layout.value };
}

export function pieceAt(layout: Layout, index: number): Piece {
  const piece = layout.pieces[index];
  if (!piece) throw new Error(`no piece ${index}`);
  return piece;
}

export function rowAt(layout: Layout, pieceIndex: number, rowIndex: number): Row {
  const row = pieceAt(layout, pieceIndex).rows[rowIndex];
  if (!row) throw new Error(`no row ${pieceIndex}/${rowIndex}`);
  return row;
}

export function boxAt(layout: Layout, pieceIndex: number, rowIndex: number, boxIndex: number): Box {
  const box = rowAt(layout, pieceIndex, rowIndex).boxes[boxIndex];
  if (!box) throw new Error(`no box ${pieceIndex}/${rowIndex}/${boxIndex}`);
  return box;
}

export function blockAt(page: Page, id: string): Block {
  const block = page.blocks.find((b) => b.id === id);
  if (!block) throw new Error(`no block ${id}`);
  return block;
}
