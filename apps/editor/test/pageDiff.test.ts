import type { Block } from '@layout-synth/layout';
import { describe, expect, it } from 'vitest';
import { diffBlocks } from '../src/model/pageDiff';

const t = (id: string, text = id): Block => ({ id, kind: 'text', text });
const ids = ['a', 'b', 'c', 'd', 'e'].map((id) => t(id));

describe('diffBlocks', () => {
  it('finds nothing to do for equal pages, even with new block objects', () => {
    expect(diffBlocks(ids, ids.map((b) => ({ ...b })))).toEqual({ kind: 'none' });
  });

  it('turns a changed block into a one-block splice', () => {
    const next = ids.map((b) => (b.id === 'c' ? t('c', 'changed') : b));
    expect(diffBlocks(ids, next)).toEqual({ kind: 'splice', index: 2, deleteCount: 1, blocks: [t('c', 'changed')] });
  });

  it('recognises insert and delete', () => {
    expect(diffBlocks(ids, [...ids.slice(0, 2), t('x'), ...ids.slice(2)])).toEqual({ kind: 'splice', index: 2, deleteCount: 0, blocks: [t('x')] });
    expect(diffBlocks(ids, [...ids.slice(0, 4)])).toEqual({ kind: 'splice', index: 4, deleteCount: 1, blocks: [] });
  });

  it('recognises a move down and a move up', () => {
    const [a, b, c, d, e] = ids as [Block, Block, Block, Block, Block];
    expect(diffBlocks(ids, [b, c, d, a, e])).toEqual({ kind: 'move', from: 0, to: 3 });
    expect(diffBlocks(ids, [a, e, b, c, d])).toEqual({ kind: 'move', from: 4, to: 1 });
  });

  it('falls back to a splice for a swap that is not one move', () => {
    const [a, b, c, d, e] = ids as [Block, Block, Block, Block, Block];
    expect(diffBlocks(ids, [a, c, b, e, d])).toMatchObject({ kind: 'splice', index: 1, deleteCount: 4 });
  });
});
