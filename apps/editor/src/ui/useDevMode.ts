/** Developer mode for this tab: read once from the address and storage, then kept in step with other tabs. */
import { useCallback, useEffect, useState } from 'react';
import { DEV_KEY, devModeFromUrl, writeDevMode } from '../model/devMode';
import type { KeyValueStorage } from '../model/storage';

export interface DevMode {
  on: boolean;
  leave(): void;
}

export function useDevMode(storage: KeyValueStorage): DevMode {
  const [on, setOn] = useState(() => devModeFromUrl(storage, window.location.search));
  useEffect(() => {
    const onStorage = (e: StorageEvent): void => {
      if (e.key === DEV_KEY) setOn(e.newValue === '1');
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  const leave = useCallback(() => {
    writeDevMode(storage, false);
    setOn(false);
  }, [storage]);
  return { on, leave };
}
