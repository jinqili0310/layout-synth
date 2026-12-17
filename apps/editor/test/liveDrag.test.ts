/**
 * The live drag preview (ui/liveDrag.ts, docs/editor/grid.md "Live drag"): it solves again only when the
 * prospective target or snap changes, at most once a frame, never sends a page the pointer has already left,
 * and the frame it shows is byte for byte the layout the commit gets. A cancel leaves nothing behind.
 */
import { serializeLayout, solve } from '@layout-synth/layout';
import { describe, expect, it } from 'vitest';
import type { DocBlock, EditorDoc } from '../src/model/doc';
import type { DropTarget } from '../src/model/dropJudge';
import { docAfterGesture, gestureKey, type Gesture } from '../src/model/liveDrag';
import { derivePage } from '../src/model/page';
import { sampleDoc } from '../src/model/samples';
import { stepRole, stepsOf } from '../src/model/spacing';
import { LiveDrag, type LiveClock, type LiveFrame } from '../src/ui/liveDrag';
import { createSolverHost } from '../src/worker/handler';
import type { WorkerReply, WorkerRequest } from '../src/worker/protocol';
import { LayoutSession, type Channel } from '../src/worker/session';

class FakeWorker implements Channel {
  private readonly host = createSolverHost(() => 0);
  readonly queue: WorkerRequest[] = [];
  readonly posted: WorkerRequest[] = [];
  private onReply: (reply: WorkerReply) => void = () => undefined;

  post(request: WorkerRequest): void {
    this.queue.push(request);
    this.posted.push(request);
  }

  listen(onReply: (reply: WorkerReply) => void): void {
    this.onReply = onReply;
  }

  flush(): void {
    for (let request = this.queue.shift(); request; request = this.queue.shift()) this.onReply(this.host.handle(request));
  }
}

class FakeClock implements LiveClock {
  private callbacks = new Map<number, () => void>();
  private next = 1;
  t = 0;
  now(): number {
    return this.t;
  }
  frame(cb: () => void): number {
    const id = this.next++;
    this.callbacks.set(id, cb);
    return id;
  }
  cancel(id: number): void {
    this.callbacks.delete(id);
  }
  /** Runs one animation frame. */
  tick(ms = 16): void {
    this.t += ms;
    const due = [...this.callbacks.values()];
    this.callbacks.clear();
    for (const cb of due) cb();
  }
}

const above = (id: string): DropTarget => ({ id, where: 'before' });
const beside = (id: string, first: number): DropTarget => ({
  id, where: 'after', beside: true, side: 'right',
  split: { x: 0, kind: 'column', first, second: 12 - first, label: '', sideLabel: { left: '', right: '' } },
});

function open(doc: EditorDoc = sampleDoc('p')) {
  const worker = new FakeWorker();
  const clock = new FakeClock();
  const frames: (LiveFrame | undefined)[] = [];
  const drag = new LiveDrag((onState) => new LayoutSession(worker, onState), clock, (f) => frames.push(f));
  drag.begin(doc);
  worker.flush();
  const edits = (): number => worker.posted.filter((r) => r.type !== 'verify').length - 1;
  return { doc, worker, clock, frames, drag, edits };
}

/** The editor's own session, as the commit and the undo drive it: each document is one sync. */
function mainSession() {
  const worker = new FakeWorker();
  const session = new LayoutSession(worker, () => undefined);
  return {
    solve(doc: EditorDoc): string | undefined {
      session.sync(derivePage(doc).drawn);
      worker.flush();
      const layout = session.current().layout;
      return layout && serializeLayout(layout);
    },
  };
}

/** A gap dragged one step wider: a settings change, so the solver loads the page again. */
function gapGesture(doc: EditorDoc): Gesture[] {
  const out = stepRole(doc.heuristic, stepsOf(doc), 'rowGap', 1);
  return out.ok ? [{ kind: 'gap', steps: out.steps }] : [];
}

const solvedBytes = (doc: EditorDoc): string => serializeLayout(solve(derivePage(doc).drawn));

describe('gestureKey', () => {
  it('changes with the target, the snapped split and the span, and only then', () => {
    const move = (target: DropTarget): Gesture => ({ kind: 'move', id: 's8', target });
    expect(gestureKey(move(above('s5')))).toBe(gestureKey(move(above('s5'))));
    expect(gestureKey(move(above('s5')))).not.toBe(gestureKey(move(above('s6'))));
    expect(gestureKey(move(beside('s1', 6)))).not.toBe(gestureKey(move(beside('s1', 8))));
    expect(gestureKey({ kind: 'resize', id: 's2', span: 6 })).not.toBe(gestureKey({ kind: 'resize', id: 's2', span: 8 }));
    const candidate = sampleDoc('p');
    expect(gestureKey({ kind: 'doc', key: 'a', doc: candidate })).not.toBe(gestureKey({ kind: 'doc', key: 'b', doc: candidate }));
  });
});

describe('LiveDrag', () => {
  it('solves again only when the target changes', () => {
    const { drag, clock, worker, edits } = open();
    const g: Gesture = { kind: 'move', id: 's8', target: above('s5') };
    for (let i = 0; i < 5; i++) {
      drag.want(g);
      clock.tick();
      worker.flush();
    }
    expect(edits()).toBe(1);
    drag.want({ kind: 'move', id: 's8', target: above('s6') });
    clock.tick();
    worker.flush();
    expect(edits()).toBe(2);
  });

  it('sends one page per animation frame, the latest wanted', () => {
    const { drag, clock, worker, frames, doc, edits } = open();
    drag.want({ kind: 'move', id: 's8', target: above('s5') });
    drag.want({ kind: 'move', id: 's8', target: above('s6') });
    const last: Gesture = { kind: 'move', id: 's8', target: above('s2') };
    drag.want(last);
    expect(edits()).toBe(0);
    clock.tick();
    expect(edits()).toBe(1);
    worker.flush();
    const frame = frames.at(-1);
    expect(frame?.key).toBe(gestureKey(last));
    expect(frame && serializeLayout(frame.layout)).toBe(solvedBytes(docAfterGesture(doc, last)));
  });

  it('never sends a page the pointer left while the solver was busy, and never shows a stale reply', () => {
    const { drag, clock, worker, frames, edits } = open();
    const first: Gesture = { kind: 'move', id: 's8', target: above('s5') };
    drag.want(first);
    clock.tick();
    drag.want({ kind: 'move', id: 's8', target: above('s6') });
    clock.tick();
    const latest: Gesture = { kind: 'move', id: 's8', target: above('s2') };
    drag.want(latest);
    clock.tick();
    expect(edits()).toBe(1);
    worker.flush();
    expect(frames.filter((f) => f?.key === gestureKey(first))).toEqual([]);
    clock.tick();
    expect(edits()).toBe(2);
    worker.flush();
    expect(frames.at(-1)?.key).toBe(gestureKey(latest));
  });

  it('shows the page unchanged, with nothing solved, where no drop is allowed', () => {
    const { drag, clock, worker, frames, edits } = open();
    drag.want({ kind: 'move', id: 's8', target: above('s5') });
    clock.tick();
    worker.flush();
    drag.want(undefined);
    expect(frames.at(-1)).toBeUndefined();
    clock.tick();
    expect(edits()).toBe(1);
  });

  it('on large pages solves at most once per throttle interval, still the latest', () => {
    const { drag, clock, worker, edits, doc } = open();
    drag.begin(doc, 100);
    worker.flush();
    const base = edits();
    drag.want({ kind: 'move', id: 's8', target: above('s5') });
    clock.tick();
    worker.flush();
    drag.want({ kind: 'move', id: 's8', target: above('s6') });
    for (let i = 0; i < 4; i++) clock.tick(16);
    expect(edits() - base).toBe(1);
    clock.tick(50);
    expect(edits() - base).toBe(2);
  });

  it('commits exactly the previewed frame (move, add, resize, gap, candidate page): the main session gets the same bytes, and undo the original ones', () => {
    const { drag, clock, worker, doc } = open();
    const added: DocBlock = { id: 'new-1', kind: 'text', text: 'Fresh' };
    const gestures: Gesture[] = [
      { kind: 'move', id: 's8', target: beside('s1', 8) },
      { kind: 'add', block: added, target: above('s6') },
      { kind: 'resize', id: 's2', span: 6 },
      ...gapGesture(doc),
      { kind: 'doc', key: 'option-2', doc: docAfterGesture(doc, { kind: 'resize', id: 's3', span: 4 }) },
    ];
    for (const g of gestures) {
      drag.begin(doc);
      for (const hover of [{ kind: 'move', id: 's8', target: above('s3') } as Gesture, g]) {
        drag.want(hover);
        clock.tick();
        worker.flush();
      }
      const drop = drag.finish();
      expect(drop?.frame?.key).toBe(gestureKey(g));
      expect(drop?.frame && serializeLayout(drop.frame.layout)).not.toBe(solvedBytes(doc));
      const shown = drop?.frame && serializeLayout(drop.frame.layout);
      const main = mainSession();
      const before = main.solve(doc);
      expect(main.solve(docAfterGesture(doc, drop?.gesture ?? g))).toBe(shown);
      expect(main.solve(doc)).toBe(before);
    }
  });

  it('drops on the target under the pointer even when its frame has not come yet, and on the target when nothing was shown', () => {
    const { drag, clock, worker } = open();
    drag.want({ kind: 'move', id: 's8', target: above('s5') });
    clock.tick();
    worker.flush();
    const last: Gesture = { kind: 'move', id: 's8', target: above('s6') };
    drag.want(last);
    expect(drag.finish()).toEqual({ gesture: last, frame: undefined });
    const fresh = open();
    const flick: Gesture = { kind: 'move', id: 's8', target: above('s2') };
    fresh.drag.want(flick);
    expect(fresh.drag.finish()).toEqual({ gesture: flick, frame: undefined });
  });

  it('keeps the dropped frame on screen until it is released, so the drop never flickers', () => {
    const { drag, clock, worker, frames } = open();
    drag.want({ kind: 'move', id: 's8', target: above('s5') });
    clock.tick();
    worker.flush();
    const count = frames.length;
    drag.finish();
    expect(frames.length).toBe(count);
    drag.release();
    expect(frames.at(-1)).toBeUndefined();
  });

  it('a cancel leaves the page as it was: no frame, nothing to commit, the document untouched', () => {
    const { drag, clock, worker, frames, doc } = open();
    const bytes = JSON.stringify(doc);
    drag.want({ kind: 'move', id: 's8', target: above('s5') });
    clock.tick();
    worker.flush();
    expect(frames.at(-1)).toBeDefined();
    drag.cancel();
    expect(frames.at(-1)).toBeUndefined();
    expect(drag.finish()).toBeUndefined();
    expect(JSON.stringify(doc)).toBe(bytes);
  });

  it('warms its solver with the page between drags, so a drag on that page starts with nothing to load', () => {
    const doc = sampleDoc('p');
    const worker = new FakeWorker();
    const drag = new LiveDrag((onState) => new LayoutSession(worker, onState), new FakeClock(), () => undefined);
    drag.warm(doc);
    worker.flush();
    const loaded = worker.posted.length;
    expect(loaded).toBe(1);
    drag.begin(doc);
    expect(worker.posted.length).toBe(loaded);
    drag.want({ kind: 'move', id: 's8', target: above('s5') });
    drag.warm(sampleDoc('q'));
    expect(worker.posted.length).toBe(loaded);
  });
});
