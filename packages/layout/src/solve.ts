import type { Layout, LayoutPage } from './types.generated';

export class LayoutError extends Error {
  readonly code: 'layout.not-implemented';

  constructor(code: 'layout.not-implemented', message: string) {
    super(message);
    this.name = 'LayoutError';
    this.code = code;
  }
}

/**
 * Lays out a page at every viewport width from 320 to 2560 px (docs/layout/SPEC.md section 5).
 * The search arrives in session 2; until then this throws.
 */
export function solve(page: LayoutPage): Layout {
  throw new LayoutError('layout.not-implemented', `solve is not implemented yet (${page.blocks.length} blocks)`);
}
