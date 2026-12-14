/** The "First steps" checklist: six things to try, ticked as they are done, kept in the browser. */
import type { KeyValueStorage } from './storage';

export type StepId = 'add' | 'beside' | 'move' | 'resize' | 'another' | 'preview';

export interface Step {
  id: StepId;
  label: string;
  hint: string;
}

export const FIRST_STEPS: readonly Step[] = [
  { id: 'add', label: 'Add a block', hint: 'Click a name on the right, or drag it onto the page' },
  { id: 'beside', label: 'Put one block beside another', hint: 'Click a block, then + on its right edge' },
  { id: 'move', label: 'Move a block', hint: 'Drag it anywhere on the block' },
  { id: 'resize', label: 'Resize a block', hint: 'Click it, then drag its side' },
  { id: 'another', label: 'Try another layout', hint: 'Above the page, on the right' },
  { id: 'preview', label: 'See it as a visitor', hint: 'Preview, top right' },
];

export const FIRST_STEPS_KEY = 'layout-editor:first-steps';

export interface FirstStepsState {
  done: StepId[];
  closed: boolean;
}

const IDS: ReadonlySet<string> = new Set(FIRST_STEPS.map((s) => s.id));

export function readFirstSteps(storage: KeyValueStorage): FirstStepsState {
  try {
    const value: unknown = JSON.parse(storage.getItem(FIRST_STEPS_KEY) ?? 'null');
    if (typeof value !== 'object' || value === null) return { done: [], closed: false };
    const record = value as { done?: unknown; closed?: unknown };
    const done = Array.isArray(record.done) ? record.done.filter((id): id is StepId => typeof id === 'string' && IDS.has(id)) : [];
    return { done: [...new Set(done)], closed: record.closed === true };
  } catch {
    return { done: [], closed: false };
  }
}

export function writeFirstSteps(storage: KeyValueStorage, state: FirstStepsState): void {
  try {
    storage.setItem(FIRST_STEPS_KEY, JSON.stringify(state));
  } catch {
    // A full store only loses the ticks.
  }
}

export function tick(state: FirstStepsState, id: StepId): FirstStepsState {
  return state.done.includes(id) ? state : { ...state, done: [...state.done, id] };
}
