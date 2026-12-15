/**
 * The pages the tests use, on the landing site (docs/editor/test-pages.md): the engine explainer and the website
 * sample (the design proof and most e2e scripts), one block of every palette kind (the Turn into tests), and the
 * seeded random pages of the sample tests. Each is built by the same function the tests call, so the two cannot
 * drift. They stay out of the site's menu; the sidebar lists them under "Test pages".
 */
import { blockOfKind } from './convertBuild';
import type { DocBlock, EditorDoc } from './doc';
import { PALETTE, type AddKind } from './labels';
import { randomDoc, sampleDoc, websiteDoc } from './samples';
import type { Site } from './site';

export const TEST_PAGE_PREFIX = 'test-';

/**
 * The seeded random pages (seed, block count): a small, a medium and a large one. The large one leaves room for the
 * site's top and footer, so the page laid out holds exactly the model's 1000 blocks (SPEC 2, `maxBlocks`).
 */
export const RANDOM_TEST_PAGES: readonly { seed: number; blocks: number }[] = [
  { seed: 1, blocks: 30 },
  { seed: 2, blocks: 200 },
  { seed: 3, blocks: 998 },
];

export const PALETTE_KINDS: readonly AddKind[] = PALETTE.flatMap((group) => group.items.map((item) => item.kind));

/**
 * One block of every kind in the Add tab, in palette order, as Add makes it (`blockOfKind`); a typed kind, which
 * Add leaves empty for the user to type in, says its palette name and description, since empty blocks are not
 * laid out.
 */
export function everyKindDoc(id: string): EditorDoc {
  const items = PALETTE.flatMap((group) => group.items);
  const blocks = items.map((item): DocBlock => {
    const block = blockOfKind(`n-${item.kind}`, item.kind);
    if (block.kind !== 'text' && block.kind !== 'heading') return block;
    return { ...block, text: block.kind === 'text' ? `${item.label}: ${item.description.toLowerCase()}, in the reading measure.` : item.label };
  });
  return { id, title: 'Every block kind', heuristic: { kind: 'golden' }, blocks };
}

export function isTestPage(id: string): boolean {
  return id.startsWith(TEST_PAGE_PREFIX);
}

/** Every test page, in a fixed order, with fixed ids and readable titles; a fresh copy on every call. */
export function testPages(): EditorDoc[] {
  const random = RANDOM_TEST_PAGES.map(({ seed, blocks }) => ({
    ...randomDoc(`${TEST_PAGE_PREFIX}random-${seed}-${blocks}`, { seed, blocks }),
    title: `Random page · seed ${seed} · ${blocks} blocks`,
  }));
  return [
    { ...sampleDoc(`${TEST_PAGE_PREFIX}engine`), title: 'Engine explainer' },
    { ...websiteDoc(`${TEST_PAGE_PREFIX}website`), title: 'Website sample' },
    everyKindDoc(`${TEST_PAGE_PREFIX}every-kind`),
    ...random,
  ];
}

/** The test pages a site with these page ids lacks. */
export function missingTestPages(have: readonly { id: string }[]): EditorDoc[] {
  const ids = new Set(have.map((p) => p.id));
  return testPages().filter((doc) => !ids.has(doc.id));
}

/** The site with these pages left out of its menu. */
export function hideFromMenu(site: Site, ids: readonly string[]): Site {
  const hidden = [...(site.hidden ?? [])];
  for (const id of ids) if (!hidden.includes(id)) hidden.push(id);
  return hidden.length === (site.hidden ?? []).length ? site : { ...site, hidden };
}
