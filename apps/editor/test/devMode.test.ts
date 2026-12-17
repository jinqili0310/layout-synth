/** Developer mode is off unless `?dev=1` turns it on; it is kept in the browser until `?dev=0` (R52). */
import { describe, expect, it } from 'vitest';
import { DEV_KEY, devModeFromUrl, writeDevMode } from '../src/model/devMode';
import type { KeyValueStorage } from '../src/model/storage';

function memory(): KeyValueStorage & { keys(): string[] } {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
    keys: () => [...map.keys()],
  };
}

describe('devModeFromUrl', () => {
  it('is off for a merchant and writes nothing', () => {
    const storage = memory();
    expect(devModeFromUrl(storage, '')).toBe(false);
    expect(devModeFromUrl(storage, '?dev=yes&w=1440')).toBe(false);
    expect(storage.keys()).toEqual([]);
  });

  it('turns on with ?dev=1 and stays on across loads', () => {
    const storage = memory();
    expect(devModeFromUrl(storage, '?w=1440&dev=1')).toBe(true);
    expect(devModeFromUrl(storage, '')).toBe(true);
    expect(storage.getItem(DEV_KEY)).toBe('1');
  });

  it('turns off with ?dev=0 or when left', () => {
    const storage = memory();
    devModeFromUrl(storage, '?dev=1');
    expect(devModeFromUrl(storage, '?dev=0')).toBe(false);
    expect(devModeFromUrl(storage, '')).toBe(false);
    devModeFromUrl(storage, '?dev=1');
    writeDevMode(storage, false);
    expect(storage.keys()).toEqual([]);
  });
});
