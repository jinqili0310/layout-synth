/**
 * The live drag preview (docs/editor/grid.md, "Live drag"). While a block is moved, resized or added, or a gap is
 * dragged, the page the drop would give is solved by a second solver session, incrementally from the page it
 * solved last, and drawn in place of the page. It is solved again only when the gesture's key (the target with
 * its snapped split, the span, the steps) changes; at most one page is sent per animation frame, and none while
 * the solver is still busy: the newest wanted gesture waits and the ones the pointer has left are never sent,
 * which is the cancel of a stale solve. A reply is shown only if it is still the wanted gesture's. Large pages
 * are throttled to one solve per `throttleMs`. Letting go hands back what was shown, and the frame stays on
 * screen until `release` (once the editor's own layout has caught up), so the drop does not flicker.
 */
import type { Layout, LayoutPage } from '@layout-synth/layout';
import type { Report } from '@layout-synth/layout-verify';
import type { EditorDoc } from '../model/doc';
import { docAfterGesture, gestureKey, type Gesture } from '../model/liveDrag';
import { derivePage, type Placeholder } from '../model/page';
import { diffBlocks } from '../model/pageDiff';
import type { LayoutSession, SessionState } from '../worker/session';

export interface LiveClock {
  now(): number;
  frame(cb: () => void): number;
  cancel(id: number): void;
}

export interface LiveFrame {
  key: string;
  gesture: Gesture;
  /** The document after the gesture, and the page the solver laid out (derivePage(doc).drawn). */
  doc: EditorDoc;
  page: LayoutPage;
  placeholders: ReadonlyMap<string, Placeholder>;
  layout: Layout;
  /** From the page being sent to its layout arriving. */
  ms: number;
}

export interface LiveDrop {
  gesture: Gesture;
  /** The frame shown at the drop; undefined when the drop came before any frame was solved. */
  frame: LiveFrame | undefined;
}

export interface LiveStats {
  /** Pages sent to the solver, and frames shown. */
  solves: number;
  frames: number;
  /** Main-thread time of each send and of each received frame (ms). */
  work: number[];
  /** Round trips, from send to layout (ms). */
  trips: number[];
}

type SessionFactory = (onState: (state: SessionState) => void) => LayoutSession;

type Sent = Omit<LiveFrame, 'layout' | 'ms'> & { at: number };

const settingsOf = (p: LayoutPage): string => {
  const { blocks: _b, ...rest } = p;
  return JSON.stringify(Object.entries(rest).filter(([, v]) => v !== undefined).sort(([x], [y]) => (x < y ? -1 : 1)));
};

/** The solver lays out `a` and `b` the same way: equal settings and equal blocks. */
export function samePage(a: LayoutPage, b: LayoutPage): boolean {
  return a === b || (settingsOf(a) === settingsOf(b) && diffBlocks(a.blocks, b.blocks).kind === 'none');
}

export class LiveDrag {
  private session: LayoutSession | undefined;
  private base: EditorDoc | undefined;
  private throttleMs = 0;
  private wanted: { key: string; gesture: Gesture } | undefined;
  private queued = false;
  private sent: Sent | undefined;
  private shown: LiveFrame | undefined;
  private raf = 0;
  private lastSend = -Infinity;
  private dragging = false;
  readonly stats: LiveStats = { solves: 0, frames: 0, work: [], trips: [] };
  /** Set to check every shown frame with the verifier, as it is shown (undefined: the check failed). */
  check: ((report: Report | undefined) => void) | undefined;

  constructor(private readonly make: SessionFactory, private readonly clock: LiveClock, private readonly onFrame: (frame: LiveFrame | undefined) => void) {}

  /** A drag starts on `doc`: the page as it is is synced, so the first preview is one small edit. */
  begin(doc: EditorDoc, throttleMs = 0): void {
    this.stop();
    this.dragging = true;
    this.base = doc;
    this.throttleMs = throttleMs;
    this.show(undefined);
    this.solver().sync(derivePage(doc).drawn);
  }

  /** Between drags: the solver loads `doc` now, so the next drag's first preview is one small edit. */
  warm(doc: EditorDoc): void {
    if (!this.dragging) this.solver().sync(derivePage(doc).drawn);
  }

  /** The pointer is on `gesture`'s target (undefined: on no legal one, so the page is shown unchanged). */
  want(gesture: Gesture | undefined): void {
    const key = gesture && gestureKey(gesture);
    if (key === this.wanted?.key) return;
    this.wanted = gesture && key !== undefined ? { key, gesture } : undefined;
    if (!gesture) this.show(undefined);
    // Back on the target already shown: nothing to solve.
    this.queued = gesture !== undefined && key !== this.shown?.key;
    if (this.queued) this.schedule();
  }

  /**
   * The drop: the target under the pointer, with its frame when that is the one shown. A drop before the target's
   * frame came commits the target its cue names, without a frame (the editor solves it). The frame stays until `release`.
   */
  finish(): LiveDrop | undefined {
    const wanted = this.wanted;
    const frame = this.shown;
    this.stop();
    this.dragging = false;
    if (frame && (!wanted || wanted.key === frame.key)) return { gesture: frame.gesture, frame };
    if (frame) this.show(undefined);
    return wanted && { gesture: wanted.gesture, frame: undefined };
  }

  /** Escape, a drop off the page, or a drop on no target: nothing to commit, and the page as it was. */
  cancel(): void {
    this.stop();
    this.dragging = false;
    this.show(undefined);
  }

  /** The editor's layout now shows the dropped page: stop drawing the frame. */
  release(): void {
    this.show(undefined);
  }

  current(): LiveFrame | undefined {
    return this.shown;
  }

  /** The solver session the frames come from (for checking a shown frame with the verifier). */
  solver(): LayoutSession {
    this.session ??= this.make((state) => this.receive(state));
    return this.session;
  }

  private stop(): void {
    this.clock.cancel(this.raf);
    this.raf = 0;
    this.wanted = undefined;
    this.queued = false;
    this.sent = undefined;
  }

  private schedule(): void {
    if (this.raf === 0) this.raf = this.clock.frame(() => this.tick());
  }

  private tick(): void {
    this.raf = 0;
    if (!this.queued || !this.wanted || !this.base || this.wanted.key === this.shown?.key) return;
    const ready = this.solver().current().pending === 0 && this.clock.now() - this.lastSend >= this.throttleMs;
    if (!ready) {
      this.schedule();
      return;
    }
    const start = this.clock.now();
    const { key, gesture } = this.wanted;
    const doc = docAfterGesture(this.base, gesture);
    const { drawn: page, placeholders } = derivePage(doc);
    this.queued = false;
    this.lastSend = start;
    this.sent = { key, gesture, doc, page, placeholders, at: start };
    this.stats.solves++;
    this.solver().sync(page);
    this.stats.work.push(this.clock.now() - start);
    // An equal page is not sent again; the session already holds its layout.
    this.receive(this.solver().current());
  }

  private receive(state: SessionState): void {
    const sent = this.sent;
    if (!sent || state.pending > 0 || !state.layout || !state.page || !samePage(state.page, sent.page)) return;
    this.sent = undefined;
    if (sent.key !== this.wanted?.key) return;
    const now = this.clock.now();
    this.stats.trips.push(now - sent.at);
    this.stats.frames++;
    const { at, ...frame } = sent;
    this.show({ ...frame, layout: state.layout, ms: now - at });
    const check = this.check;
    if (check) this.solver().verify(sent.page, 'drawn').then(check, () => check(undefined));
  }

  private show(frame: LiveFrame | undefined): void {
    if (frame === this.shown) return;
    this.shown = frame;
    this.onFrame(frame);
  }
}
