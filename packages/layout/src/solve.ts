import { createSolver } from './solver';
import type { Layout } from './types.generated';

/**
 * Lays out a page at every viewport width from 320 to 2560 px (docs/layout/SPEC.md section 5): canonical
 * row instances whose structure and heights at each width are exactly createSolver(page).at(w)'s. Throws
 * layout.invalid-page for an invalid page.
 */
export function solve(page: unknown): Layout {
  return createSolver(page).layout();
}
