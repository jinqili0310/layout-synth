/**
 * The editor's worker session over the real worker logic: whatever edits arrive, the layout it holds must be
 * the full solve of the page it says it holds, including after a failed request.
 */
import { serializeLayout, solve, type Block, type LayoutPage } from '@layout-synth/layout';
import { fuzzPage, randomBlock, randomMix, seededRandom } from '@layout-synth/layout/fuzz';
import { describe, expect, it } from 'vitest';
import { createSolverHost } from '../src/worker/handler';
import type { WorkerReply, WorkerRequest } from '../src/worker/protocol';
import { LayoutSession, type Channel, type SessionState } from '../src/worker/session';

/** A worker that answers when `flush` is called, like a real one answering later; `breakIds` fail on the way back. */
class FakeWorker implements Channel {
  private readonly host = createSolverHost(() => 0);
  private readonly queue: WorkerRequest[] = [];
  private onReply: (reply: WorkerReply) => void = () => undefined;
  readonly breakIds = new Set<number>();

  post(request: WorkerRequest): void {
    this.queue.push(request);
  }

  listen(onReply: (reply: WorkerReply) => void): void {
    this.onReply = onReply;
  }

  flush(): void {
    for (let request = this.queue.shift(); request; request = this.queue.shift()) {
      const reply = this.host.handle(request);
      this.onReply(this.breakIds.has(request.id) ? { id: request.id, type: 'failed', message: 'lost' } : reply);
    }
  }
}

function open(): { worker: FakeWorker; session: LayoutSession; states: SessionState[] } {
  const worker = new FakeWorker();
  const states: SessionState[] = [];
  return { worker, session: new LayoutSession(worker, (s) => states.push(s)), states };
}

function expectSolved(state: SessionState, page: LayoutPage): void {
  expect(state.page).toEqual(page);
  if (!state.layout) throw new Error('no layout');
  expect(serializeLayout(state.layout)).toBe(serializeLayout(solve(page)));
}

/** A sequence of pages, each one random edit away from the one before. */
function editedPages(seed: number, start: LayoutPage, count: number): LayoutPage[] {
  const next = seededRandom(seed);
  const mix = randomMix(next);
  const pages: LayoutPage[] = [];
  let blocks: Block[] = start.blocks.slice();
  for (let i = 0; i < count; i++) {
    blocks = blocks.slice();
    const at = Math.floor(next() * (blocks.length + 1));
    const roll = next();
    if (roll < 0.35 || blocks.length < 2) blocks.splice(at, 0, randomBlock(next, `e${seed}x${i}`, mix));
    else if (roll < 0.6) blocks.splice(Math.min(at, blocks.length - 1), 1);
    else if (roll < 0.8) blocks.splice(Math.min(at, blocks.length - 1), 1, randomBlock(next, `e${seed}u${i}`, mix));
    else {
      const [moved] = blocks.splice(Math.min(at, blocks.length - 1), 1);
      if (moved) blocks.splice(Math.floor(next() * (blocks.length + 1)), 0, moved);
    }
    pages.push({ ...start, blocks });
  }
  return pages;
}

describe('LayoutSession', () => {
  it('ends on the full solve of the last page after many edits answered one by one', () => {
    const { worker, session, states } = open();
    const start = fuzzPage(3, 0, 80);
    session.sync(start);
    worker.flush();
    editedPages(1, start, 24).forEach((page, i) => {
      session.sync(page);
      worker.flush();
      if (i % 8 === 7) expectSolved(session.current(), page);
    });
    expect(states.at(-1)?.lastOp?.type).toBe('edit');
  }, 30_000);

  it('applies a burst of queued edits in order and is idle afterwards', () => {
    const { worker, session } = open();
    const start = fuzzPage(4, 2, 60);
    session.sync(start);
    const pages = editedPages(2, start, 25);
    for (const page of pages) session.sync(page);
    // A random move can put a block back where it was; that page is no edit.
    const edits = pages.filter((page, i) => JSON.stringify(page) !== JSON.stringify(pages[i - 1] ?? start)).length;
    expect(edits).toBeGreaterThan(20);
    expect(session.current().pending).toBe(1 + edits);
    worker.flush();
    const last = pages.at(-1);
    if (!last) throw new Error('no pages');
    expectSolved(session.current(), last);
    expect(session.current().pending).toBe(0);
  });

  it('reloads after a lost reply and ignores answers to requests sent before the reload', () => {
    const { worker, session } = open();
    const start = fuzzPage(6, 1, 50);
    session.sync(start);
    worker.flush();
    const pages = editedPages(3, start, 6);
    worker.breakIds.add(3);
    for (const page of pages) session.sync(page);
    worker.flush();
    worker.flush();
    const last = pages.at(-1);
    if (!last) throw new Error('no pages');
    expectSolved(session.current(), last);
    expect(session.current().error).toBeUndefined();
  });

  it('reports an invalid page and loads again once the page is valid', () => {
    const { worker, session } = open();
    const good = fuzzPage(7, 0, 20);
    session.sync({ ...good, blocks: [...good.blocks, { id: 'bad', kind: 'text', text: '' }] });
    worker.flush();
    expect(session.current().error).toBeTruthy();
    expect(session.current().layout).toBeUndefined();
    session.sync(good);
    worker.flush();
    expectSolved(session.current(), good);
  });

  it('switches heuristic by loading the page again', () => {
    const { worker, session } = open();
    const page = fuzzPage(8, 0, 30);
    session.sync({ ...page, heuristic: { kind: 'golden' } });
    session.sync({ ...page, heuristic: { kind: 'modular', ratio: 'major-third' } });
    worker.flush();
    expectSolved(session.current(), { ...page, heuristic: { kind: 'modular', ratio: 'major-third' } });
    expect(session.current().lastOp?.type).toBe('load');
  });

  it('loads the page again for another variant, and later edits keep it', () => {
    const { worker, session } = open();
    const page = fuzzPage(8, 0, 30);
    session.sync(page);
    worker.flush();
    session.sync({ ...page, variant: 3 });
    worker.flush();
    expectSolved(session.current(), { ...page, variant: 3 });
    expect(session.current().lastOp?.type).toBe('load');
    expect(serializeLayout(solve({ ...page, variant: 3 }))).not.toBe(serializeLayout(solve(page)));
    const [edited] = editedPages(5, { ...page, variant: 3 }, 1);
    if (!edited) throw new Error('no page');
    session.sync(edited);
    worker.flush();
    expectSolved(session.current(), edited);
  }, 30_000);

  it('runs the independent verifier on the loaded page', async () => {
    const { worker, session } = open();
    session.sync(fuzzPage(9, 0, 40));
    worker.flush();
    const report = session.verify();
    worker.flush();
    await expect(report).resolves.toMatchObject({ ok: true });
    expect(session.current().pending).toBe(0);
  });

  it('is not left busy by a verify request that fails', async () => {
    const { worker, session } = open();
    session.sync(fuzzPage(10, 0, 20));
    worker.flush();
    const report = session.verify();
    worker.breakIds.add(2);
    worker.flush();
    await expect(report).rejects.toThrow('lost');
    expect(session.current().pending).toBe(0);
    expect(session.current().error).toBeUndefined();
  });
});
