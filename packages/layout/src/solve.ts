import { LayoutError } from './errors';
import type { Layout, LayoutPage } from './types.generated';

/**
 * Lays out a page at every viewport width from 320 to 2560 px (docs/layout/SPEC.md section 5).
 * Pieces across widths arrive in session 3; until then this throws. `solveAt` lays out one width.
 */
export function solve(page: LayoutPage): Layout {
  throw new LayoutError('layout.not-implemented', `solve is not implemented yet (${page.blocks.length} blocks)`);
}
