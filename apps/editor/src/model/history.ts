/**
 * Undo and redo for one document. Each change records the document before it, except that a run of changes
 * with the same coalescing key close together in time (typing into one block) is one step.
 */

export interface History<T> {
  past: readonly T[];
  future: readonly T[];
  /** Key and time of the last recorded change, for coalescing. */
  lastKey: string | undefined;
  lastAt: number;
}

export const HISTORY_LIMIT = 200;
export const COALESCE_MS = 800;

export function emptyHistory<T>(): History<T> {
  return { past: [], future: [], lastKey: undefined, lastAt: -Infinity };
}

/** The history after `before` was changed into something new; `key` groups a run of similar edits. */
export function record<T>(history: History<T>, before: T, key: string | undefined, now: number): History<T> {
  const coalesce = key !== undefined && key === history.lastKey && now - history.lastAt <= COALESCE_MS;
  if (coalesce) return { ...history, future: [], lastAt: now };
  const past = [...history.past, before].slice(-HISTORY_LIMIT);
  return { past, future: [], lastKey: key, lastAt: now };
}

/** The document to go back to and the history after it, or undefined when there is nothing to undo. */
export function undo<T>(history: History<T>, current: T): { value: T; history: History<T> } | undefined {
  const value = history.past[history.past.length - 1];
  if (value === undefined) return undefined;
  return {
    value,
    history: { past: history.past.slice(0, -1), future: [current, ...history.future], lastKey: undefined, lastAt: -Infinity },
  };
}

export function redo<T>(history: History<T>, current: T): { value: T; history: History<T> } | undefined {
  const [value, ...future] = history.future;
  if (value === undefined) return undefined;
  return {
    value,
    history: { past: [...history.past, current].slice(-HISTORY_LIMIT), future, lastKey: undefined, lastAt: -Infinity },
  };
}
