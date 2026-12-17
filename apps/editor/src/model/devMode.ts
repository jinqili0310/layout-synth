/**
 * Developer mode (R52): the engine and test tools (sample and random pages, box outlines, Verify) are not for
 * merchants, so the editor shows them only when `?dev=1` was opened in this browser. The choice is kept in the
 * browser until `?dev=0` or "Leave developer mode".
 */
import type { KeyValueStorage } from './storage';

export const DEV_KEY = 'layout-editor:dev';

export function readDevMode(storage: KeyValueStorage): boolean {
  return storage.getItem(DEV_KEY) === '1';
}

export function writeDevMode(storage: KeyValueStorage, on: boolean): void {
  if (on) storage.setItem(DEV_KEY, '1');
  else storage.removeItem(DEV_KEY);
}

/** Applies `?dev=1` or `?dev=0` from the address, then returns whether developer mode is on. */
export function devModeFromUrl(storage: KeyValueStorage, search: string): boolean {
  const asked = new URLSearchParams(search).get('dev');
  if (asked === '1') writeDevMode(storage, true);
  else if (asked === '0') writeDevMode(storage, false);
  return readDevMode(storage);
}
