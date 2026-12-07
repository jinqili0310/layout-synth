import { describe, expect, it } from 'vitest';
import { LayoutError, solve, type LayoutPage } from '../src/index';

describe('solve (scaffold)', () => {
  it('throws a typed not-implemented error until pieces across widths land (session 3)', () => {
    const page: LayoutPage = { format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks: [] };
    const attempt = () => solve(page);
    expect(attempt).toThrow(LayoutError);
    expect(attempt).toThrow(expect.objectContaining({ code: 'layout.not-implemented' }));
  });
});
