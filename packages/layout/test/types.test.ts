import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GENERATED_FILE, generateTypes } from '../scripts/gen-types';

describe('generated types', () => {
  it('match the schemas in docs/layout/schema (run `yarn workspace @layout-synth/layout gen:types`)', async () => {
    expect(readFileSync(GENERATED_FILE, 'utf8')).toBe(await generateTypes());
  });
});
