/**
 * The editor's side of the solver worker. `sync(page)` sends the one edit that turns the last page sent into
 * this one (a full load when the heuristic, the variant or the density changes); each reply is applied to the rows of the page it belongs
 * to, so what is drawn always is the layout of a page the worker really solved. After a failure the session
 * reloads the latest page and ignores replies to requests sent before the reload. When the worker raises an
 * error instead of answering, every request in flight is given up and the next sync loads again.
 */
import type { Layout, LayoutPage } from '@layout-synth/layout';
import type { Report } from '@layout-synth/layout-verify';
import { diffBlocks } from '../model/pageDiff';
import type { WorkerReply, WorkerRequest } from './protocol';

export interface Channel {
  post(request: WorkerRequest): void;
  /** `onLost` is called when the worker fails without answering, so replies to requests in flight never come. */
  listen(onReply: (reply: WorkerReply) => void, onLost: (message: string) => void): void;
}

export interface SessionState {
  /** The layout of `page`, once the first load has finished. */
  layout: Layout | undefined;
  page: LayoutPage | undefined;
  /** Requests the worker has not answered yet. */
  pending: number;
  lastOp: { type: 'load' | 'edit'; ms: number } | undefined;
  error: string | undefined;
}

type RequestBody = WorkerRequest extends infer R ? (R extends WorkerRequest ? Omit<R, 'id'> : never) : never;

interface Expected {
  type: WorkerRequest['type'];
  page: LayoutPage;
  verify?: (report: Report | Error) => void;
}

/**
 * Whether two pages differ only in their blocks, so the worker can take a block edit. Any other page input
 * (heuristic, variant, density, spacing, fonts, or one added later) needs the page loaded again.
 */
export function sameSettings(a: LayoutPage, b: LayoutPage): boolean {
  const { blocks: _a, ...restA } = a;
  const { blocks: _b, ...restB } = b;
  const settings = (rest: object): string => JSON.stringify(Object.entries(rest).filter(([, v]) => v !== undefined).sort(([x], [y]) => (x < y ? -1 : 1)));
  return settings(restA) === settings(restB);
}

function applyDiff(layout: Layout, diff: { index: number; deleteCount: number; rows: Layout['rows'] }[]): Layout {
  const rows = layout.rows.slice();
  for (const d of diff) rows.splice(d.index, d.deleteCount, ...d.rows);
  return { ...layout, rows };
}

export class LayoutSession {
  private nextId = 1;
  private sent: LayoutPage | undefined;
  private readonly expected = new Map<number, Expected>();
  /** Replies to requests below this id belong to a state the worker no longer has. */
  private reloadFrom = 0;
  private state: SessionState = { layout: undefined, page: undefined, pending: 0, lastOp: undefined, error: undefined };

  constructor(private readonly channel: Channel, private readonly onChange: (state: SessionState) => void) {
    channel.listen((reply) => this.receive(reply), (message) => this.lost(message));
  }

  current(): SessionState {
    return this.state;
  }

  sync(page: LayoutPage): void {
    const sent = this.sent;
    if (!sent || !sameSettings(sent, page)) {
      this.send({ type: 'load', page }, page);
      return;
    }
    const edit = diffBlocks(sent.blocks, page.blocks);
    if (edit.kind === 'none') return;
    this.send({ type: 'edit', edit }, page);
  }

  /**
   * Verifies the worker's layout of `page`, sending it first if it has not been synced yet: every state of its
   * forms, or with `scope: 'drawn'` only the page as laid out.
   */
  verify(page: LayoutPage, scope?: 'drawn'): Promise<Report> {
    this.sync(page);
    if (!this.sent) return Promise.reject(new Error('no page is loaded'));
    const sent = this.sent;
    return new Promise((resolve, reject) => {
      const id = this.send(scope ? { type: 'verify', scope } : { type: 'verify' }, sent);
      const entry = this.expected.get(id);
      if (entry) entry.verify = (result) => (result instanceof Error ? reject(result) : resolve(result));
    });
  }

  private send(request: RequestBody, page: LayoutPage): number {
    const id = this.nextId++;
    this.sent = page;
    this.expected.set(id, { type: request.type, page });
    this.channel.post({ ...request, id } as WorkerRequest);
    this.update({ pending: this.expected.size });
    return id;
  }

  private receive(reply: WorkerReply): void {
    const entry = this.expected.get(reply.id);
    this.expected.delete(reply.id);
    if (!entry) return;
    if (entry.verify) this.settleVerify(entry.verify, reply);
    else if (reply.type === 'failed') this.fail(reply.id, reply.message, entry);
    else if (reply.id < this.reloadFrom) this.update({ pending: this.expected.size });
    else if (reply.type === 'loaded') this.accept(reply.layout, entry.page, { type: 'load', ms: reply.ms });
    else if (reply.type === 'edited' && this.state.layout) this.accept(applyDiff(this.state.layout, reply.diff), entry.page, { type: 'edit', ms: reply.ms });
  }

  private accept(layout: Layout, page: LayoutPage, lastOp: SessionState['lastOp']): void {
    this.update({ layout, page, lastOp, error: undefined, pending: this.expected.size });
  }

  /** A verify reply changes no layout; it only settles its promise and leaves one request fewer pending. */
  private settleVerify(settle: (report: Report | Error) => void, reply: WorkerReply): void {
    this.update({ pending: this.expected.size });
    if (reply.type === 'verified') settle(reply.report);
    else settle(new Error(reply.type === 'failed' ? reply.message : `unexpected reply ${reply.type} to verify`));
  }

  private fail(id: number, message: string, entry: Expected): void {
    // A request sent before the last reload fails because of the failure that caused the reload, whose message stays.
    if (id < this.reloadFrom) {
      this.update({ pending: this.expected.size });
      return;
    }
    this.update({ error: message, pending: this.expected.size });
    const page = this.sent;
    this.sent = undefined;
    this.reloadFrom = this.nextId;
    // A failed load is not retried: the next sync loads again.
    if (entry.type !== 'load' && page) this.sync(page);
  }

  private lost(message: string): void {
    const waiting = [...this.expected.values()];
    this.expected.clear();
    this.sent = undefined;
    this.reloadFrom = this.nextId;
    this.update({ error: message, pending: 0 });
    for (const entry of waiting) entry.verify?.(new Error(message));
  }

  private update(patch: Partial<SessionState>): void {
    this.state = { ...this.state, ...patch };
    this.onChange(this.state);
  }
}

/** The session over a real Web Worker. */
export function workerChannel(worker: Worker): Channel {
  return {
    post: (request) => worker.postMessage(request),
    listen: (onReply, onLost) => {
      worker.addEventListener('message', (event: MessageEvent<WorkerReply>) => onReply(event.data));
      worker.addEventListener('error', (event) => onLost(event instanceof ErrorEvent && event.message ? event.message : 'the solver stopped with an error'));
      worker.addEventListener('messageerror', () => onLost('a reply from the solver could not be read'));
    },
  };
}
