/** Messages between the editor and its solver worker. Replies come back in the order requests were sent. */
import type { Block, LayoutPage, Layout, LayoutDiff } from '@layout-synth/layout';
import type { Report } from '@layout-synth/layout-verify';

export type PageEditRequest =
  | { kind: 'move'; from: number; to: number }
  | { kind: 'splice'; index: number; deleteCount: number; blocks: Block[] };

export type WorkerRequest =
  | { id: number; type: 'load'; page: LayoutPage }
  | { id: number; type: 'edit'; edit: PageEditRequest }
  /** `scope: 'drawn'` checks only the page as laid out, for previews; by default every state of its forms. */
  | { id: number; type: 'verify'; scope?: 'drawn' };

export type WorkerReply =
  | { id: number; type: 'loaded'; layout: Layout; ms: number }
  | { id: number; type: 'edited'; diff: LayoutDiff[]; ms: number }
  /** `states`: how many visibility states of the page's forms were checked (1 when it has no conditions). */
  | { id: number; type: 'verified'; report: Report; states: number; ms: number }
  | { id: number; type: 'failed'; message: string };
