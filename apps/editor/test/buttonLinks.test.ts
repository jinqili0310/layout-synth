import { describe, expect, it } from 'vitest';
import { pageTargets } from '../src/export/targets';
import { addressHref, addressProblem, addButton, cleanTargets, layoutLinks, removeButton, setLink, type LinkBlock } from '../src/model/buttonLinks';
import { emptyDoc, type DocBlock, type EditorDoc } from '../src/model/doc';
import { buttonsLinkingTo, linkContext, pageLinkWarnings } from '../src/model/linkCheck';
import { derivePage } from '../src/model/page';
import { readDoc } from '../src/model/storage';
import { chosenLinks } from '../src/ui/siteSources';
import { deleteQuestion } from '../src/ui/pageDelete';

const hero: LinkBlock = { id: 'h', kind: 'hero', title: 'Fresh coffee', labels: ['Shop coffee', 'Visit us'] };
const home = { id: 'home', title: 'Home' };
const pages = [home, { id: 'shop', title: 'Shop' }, { id: 'club', title: 'Coffee club' }];

function docWith(...blocks: DocBlock[]): EditorDoc {
  return { ...emptyDoc('home', 'Home'), blocks };
}

describe('button links', () => {
  it('validates email, phone and web addresses', () => {
    expect(addressProblem({ mail: 'hello@fernwood.example' })).toBeUndefined();
    expect(addressProblem({ mail: 'hello@' })).toBeDefined();
    expect(addressProblem({ tel: '12' })).toBeDefined();
    expect(addressHref({ tel: '+1 555 0100' })).toBe('tel:+15550100');
    expect(addressProblem({ url: 'http://example.com' })).toBeDefined();
    expect(addressProblem({ url: 'javascript:alert(1)' })).toBeDefined();
    expect(addressHref({ url: 'https://example.com/gift' })).toBe('https://example.com/gift');
  });

  it('stores a link only while one is chosen, so going back to Automatic is byte-identical', () => {
    const linked = setLink(hero, 1, { page: 'club' });
    expect(linked.targets).toEqual([null, { page: 'club' }]);
    expect(JSON.stringify(setLink(linked, 1, null))).toBe(JSON.stringify(hero));
    expect(removeButton(linked, 1).targets).toBeUndefined();
    expect(addButton(addButton(hero, 'Email us'), 'Too many').labels).toHaveLength(3);
  });

  it('cleans stored targets: wrong shapes become Automatic, extras are dropped', () => {
    expect(cleanTargets([{ page: 'club' }, { nope: 1 }, { page: 'x' }], 2)).toEqual([{ page: 'club' }]);
    expect(cleanTargets([7, null], 2)).toBeUndefined();
    const stored = readDoc(JSON.parse(JSON.stringify(docWith({ ...hero, targets: [{ wrong: true }, { anchor: 'w' }] } as DocBlock))));
    expect((stored?.blocks[0] as LinkBlock).targets).toEqual([null, { anchor: 'w' }]);
    expect(readDoc(JSON.parse(JSON.stringify(docWith(hero))))?.blocks[0]).toEqual(hero);
  });

  it('lines chosen links up with the labels the page lays out', () => {
    const block: LinkBlock = { ...hero, labels: ['One', '', 'Three'], targets: [null, { page: 'shop' }, { mail: 'a@b.co' }] };
    expect(layoutLinks(block)).toEqual([null, { mail: 'a@b.co' }]);
    expect(layoutLinks(hero)).toBeUndefined();
  });

  it('never reaches the solver: the layout is the same with or without links', () => {
    const linked = setLink(setLink(hero, 0, { page: 'club' }), 1, { url: 'https://example.com' });
    expect(derivePage(docWith(linked)).page).toEqual(derivePage(docWith(hero)).page);
  });

  it('overrides only the chosen button; the others keep their guess', () => {
    const doc = docWith(setLink(hero, 0, { page: 'club' }));
    const { page } = derivePage(doc);
    const guess = pageTargets(home, page.blocks, pages).links.h;
    const chosen = pageTargets(home, page.blocks, pages, undefined, chosenLinks(doc)).links.h;
    expect(chosen?.[0]).toEqual({ page: 'club' });
    expect(chosen?.[1]).toEqual(guess?.[1]);
    expect(pageTargets(home, page.blocks, pages, undefined, chosenLinks(docWith(hero))).links.h).toEqual(guess);
  });

  it('exports a broken or external link as such, never as the guess', () => {
    const doc = docWith(setLink(setLink(hero, 0, { page: 'gone' }), 1, { url: 'https://example.com' }));
    const { page } = derivePage(doc);
    const links = pageTargets(home, page.blocks, pages, undefined, chosenLinks(doc)).links.h;
    expect(links?.[0]).toHaveProperty('broken');
    expect(links?.[1]).toEqual({ href: 'https://example.com/', external: true });
  });

  it('flags deleted pages, removed sections, Add to cart without a price and bad addresses', () => {
    const block = { ...hero, labels: ['A', 'B', 'C'], targets: [{ page: 'gone' }, { anchor: 'removed' }, { action: 'add' }] } as LinkBlock;
    const warnings = pageLinkWarnings([block], linkContext([block], pages));
    expect(warnings.get('h')).toBe('"A" goes to a page that was deleted; "B" goes to a section that was removed; "C" adds to the cart, but this page has no price. Choose where it links to.');
    expect(pageLinkWarnings([hero], linkContext([hero], pages)).size).toBe(0);
  });

  it('names the buttons a page delete would break', () => {
    const docs = [{ title: 'Home', blocks: [setLink(hero, 0, { page: 'club' })] }, { title: 'Shop', blocks: [hero] }];
    const refs = buttonsLinkingTo('club', docs);
    expect(refs).toEqual(['"Shop coffee" on Home']);
    expect(deleteQuestion('Coffee club', refs)).toBe('Delete "Coffee club"?\n\nThis button links to it: "Shop coffee" on Home. Its link will be flagged as broken until you choose again.');
    expect(deleteQuestion('Shop', [])).toBe('Delete "Shop"?');
  });
});
