import { describe, expect, it } from 'vitest';
import { verify } from '../src/verify';
import { constructAlone } from './construct';
import { randomPage } from './random-page';

describe('performance', () => {
  it('verifies a 1000-block page at all 2241 widths within a few seconds', () => {
    const page = randomPage(20261207, 1000, 120, { kind: 'golden' });
    const layout = constructAlone(page);
    const started = performance.now();
    const report = verify(page, layout);
    const elapsed = performance.now() - started;
    expect(report.violations).toEqual([]);
    expect(elapsed).toBeLessThan(5_000);
  }, 60_000);
});
