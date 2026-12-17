import { solve } from '@layout-synth/layout';
import { verify } from '@layout-synth/layout-verify';
import { describe, expect, it } from 'vitest';
import { autoWords, destinationOf, hostOf } from '../src/model/buttonSummary';
import { emptyDoc, type DocBlock } from '../src/model/doc';
import { fitsLabel, shortLabel } from '../src/model/labelFit';
import { derivePage } from '../src/model/page';
import { afterRemove } from '../src/ui/ItemRows';

const names = { pages: new Map([['shop', 'Shop'], ['blank', '']]), sections: new Map([['visit', 'Visit us']]) };

describe('button summary rows (R51)', () => {
  it('says where an Automatic button goes, in the guess\'s own words', () => {
    expect(autoWords('Page: Shop')).toEqual({ text: 'Shop page' });
    expect(autoWords('Section: Visit us')).toEqual({ text: 'Visit us section' });
    expect(autoWords('Web: https://www.example.com/a (new tab)')).toEqual({ text: 'example.com ↗' });
    expect(autoWords('Email: hello@example.com')).toEqual({ text: 'hello@example.com' });
    expect(autoWords('Broken: That page was deleted.')).toEqual({ text: 'Broken link', warn: 'That page was deleted.' });
    expect(autoWords('Add to cart')).toEqual({ text: 'Add to cart' });
  });

  it('names a chosen page, section or address, and flags one that is gone or unusable', () => {
    expect(destinationOf({ page: 'shop' }, '', names)).toEqual({ text: 'Shop page' });
    expect(destinationOf({ page: 'blank' }, '', names)).toEqual({ text: 'Untitled page' });
    expect(destinationOf({ page: 'gone' }, '', names).warn).toMatch(/deleted/);
    expect(destinationOf({ anchor: 'visit' }, '', names)).toEqual({ text: 'Visit us section' });
    expect(destinationOf({ anchor: 'gone' }, '', names).warn).toMatch(/removed/);
    expect(destinationOf({ url: 'https://google.com' }, '', names)).toEqual({ text: 'google.com ↗', warn: undefined });
    expect(destinationOf({ url: 'http://google.com' }, '', names)).toEqual({ text: 'http://google.com', warn: expect.stringMatching(/https/) });
    expect(destinationOf({ mail: '' }, '', names)).toEqual({ text: 'Email: no address yet', warn: expect.any(String) });
    expect(destinationOf({ action: 'add' }, '', names)).toEqual({ text: 'Add to cart' });
    expect(destinationOf(null, 'Page: Shop', names)).toEqual({ text: 'Shop page' });
  });

  it('keeps a host-less address as typed', () => {
    expect(hostOf(' not a url ')).toBe('not a url');
  });

  it('keeps the same item open when an item above it is removed', () => {
    expect(afterRemove(2, 0)).toBe(1);
    expect(afterRemove(0, 2)).toBe(0);
    expect(afterRemove(1, 1)).toBeNull();
    expect(afterRemove(null, 0)).toBeNull();
  });
});

describe('a button label too long for one line (R51)', () => {
  const hero = { id: 'h', kind: 'hero', title: 'Fresh coffee', labels: ['Join the coffee club', 'Visit us'] } as DocBlock;

  it('is shortened at a word, with "...", to a label that keeps the rule', () => {
    expect(fitsLabel('Join the coffee club')).toBe(false);
    const short = shortLabel('Join the coffee club');
    expect(short.endsWith('...') && 'Join the coffee club'.startsWith(short.slice(0, -3)) && fitsLabel(short)).toBe(true);
    expect(shortLabel('Visit us')).toBe('Visit us');
    expect(fitsLabel(shortLabel('Supercalifragilisticexpialidocious'))).toBe(true);
  });

  it('keeps the hero on the page, with a warning, and verifies at every width', () => {
    const derived = derivePage({ ...emptyDoc('home', 'Home'), blocks: [hero] });
    const laid = derived.page.blocks.find((b) => b.id === 'h');
    expect(laid?.kind === 'hero' && laid.labels[1]).toBe('Visit us');
    expect(derived.problems.get('h')?.message).toMatch(/"Join the coffee club" is too long for one line/);
    expect(verify(derived.page, solve(derived.page)).violations).toEqual([]);
  });
});
