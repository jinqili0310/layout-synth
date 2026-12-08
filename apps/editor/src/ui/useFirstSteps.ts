/** The "First steps" checklist's state, read from and written to the browser's storage. */
import { useCallback, useState } from 'react';
import { readFirstSteps, tick, writeFirstSteps, type FirstStepsState, type StepId } from '../model/firstSteps';
import type { KeyValueStorage } from '../model/storage';

export interface FirstStepsControls {
  state: FirstStepsState;
  tick(id: StepId): void;
  close(): void;
}

export function useFirstSteps(storage: KeyValueStorage): FirstStepsControls {
  const [state, setState] = useState(() => readFirstSteps(storage));
  const update = useCallback((next: (s: FirstStepsState) => FirstStepsState) => {
    setState((s) => {
      const out = next(s);
      if (out !== s) writeFirstSteps(storage, out);
      return out;
    });
  }, [storage]);
  const tickStep = useCallback((id: StepId) => update((s) => tick(s, id)), [update]);
  const close = useCallback(() => update((s) => ({ ...s, closed: true })), [update]);
  return { state, tick: tickStep, close };
}
