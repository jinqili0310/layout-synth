/**
 * Lays out Preview's other pages in a solver worker of their own, one after another, so the editor's canvas keeps its
 * worker. Layouts are kept by page, so opening Preview again only lays out the pages that changed.
 */
import type { Layout, LayoutPage } from '@layout-synth/layout';
import type { WorkerReply, WorkerRequest } from '../worker/protocol';

const MAX_KEPT = 64;
const kept = new Map<string, Layout>();
let worker: Worker | undefined;
let nextId = 0;
const waiting = new Map<number, { resolve(layout: Layout): void; reject(e: Error): void }>();

function solverWorker(): Worker {
  if (worker) return worker;
  const created = new Worker(new URL('../worker/solver.worker.ts', import.meta.url), { type: 'module' });
  created.onmessage = (e: MessageEvent<WorkerReply>) => {
    const reply = e.data;
    const pending = waiting.get(reply.id);
    if (!pending) return;
    waiting.delete(reply.id);
    if (reply.type === 'loaded') pending.resolve(reply.layout);
    else pending.reject(new Error(reply.type === 'failed' ? reply.message : `unexpected reply ${reply.type}`));
  };
  created.onerror = (e) => {
    for (const pending of waiting.values()) pending.reject(new Error(e.message || 'the solver stopped'));
    waiting.clear();
    created.terminate();
    if (worker === created) worker = undefined;
  };
  worker = created;
  return created;
}

function load(page: LayoutPage): Promise<Layout> {
  const id = ++nextId;
  const request: WorkerRequest = { id, type: 'load', page };
  return new Promise<Layout>((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    solverWorker().postMessage(request);
  });
}

export async function solvePages(pages: readonly LayoutPage[]): Promise<Layout[]> {
  const layouts: Layout[] = [];
  for (const page of pages) {
    const key = JSON.stringify(page);
    const known = kept.get(key) ?? (await load(page));
    if (kept.size >= MAX_KEPT) kept.clear();
    kept.set(key, known);
    layouts.push(known);
  }
  return layouts;
}
