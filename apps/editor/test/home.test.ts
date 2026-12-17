/** An empty store opens Home, never the engine explainer, unless `?sample=engine` asks for it (R37). */
import { describe, expect, it } from 'vitest';
import { emptyStoreDoc } from '../src/model/homePage';
import { STARTER_HOME, starterPages } from '../src/model/starter';

describe('emptyStoreDoc', () => {
  it('is the starter Home', () => {
    expect(emptyStoreDoc('')).toEqual(starterPages().find((d) => d.id === STARTER_HOME));
    expect(emptyStoreDoc('?w=1440').title).toBe('Home');
  });

  it('is the explainer only when ?sample=engine asks', () => {
    expect(emptyStoreDoc('?sample=engine').title).toBe('Sample page');
  });
});
