/**
 * Starter text that a later version had to change, rewritten in a browser that still has the old text (landing.ts).
 * G4 checks every width limit in every Look font, and these labels are wider than 9 em in one of them.
 * A fix applies only while the block still holds the starter's own old value, so a user's edit is never touched.
 */
import type { DocBlock, EditorDoc } from './doc';
import { START_SECTION } from './sections';
import { HOME_HERO } from './starterPages';
import type { PageStore } from './storage';

interface TextFix {
  page: string;
  block: string;
  field: string;
  from: unknown;
  to: unknown;
}

export const STARTER_FIXES: readonly TextFix[] = [
  { page: 'home', block: 'home-banner', field: 'items', from: ['Free delivery', 'Roasted to order', 'Compostable bags'], to: ['Free delivery', 'Roasted to order', 'Plastic-free bags'] },
  ...[1, 2, 3].map((i): TextFix => ({ page: 'gifts', block: `gifts-card-${i}`, field: 'span', from: undefined, to: 3 })),
  ...[1, 2].map((i): TextFix => ({ page: 'ridge', block: `ridge-review-${i}`, field: 'span', from: undefined, to: 3 })),
  { page: 'gifts', block: 'gifts-wrap', field: 'items', from: ['Free gift wrapping', 'A handwritten note', 'Sent any day'], to: ['Free gift wrapping', 'A written note', 'Sent any day'] },
];

/** Blocks a later version drew differently, replaced while the page still holds the old ones exactly. */
interface BlockFix {
  page: string;
  from: readonly DocBlock[];
  to: readonly DocBlock[];
  /** A section tone keyed by a heading the fix removes, moved to the section that takes its place. */
  tone?: { from: string; to: string };
}

/** Starter 3's opening of Home, before G3's hero (HOME_HERO). */
export const OLD_HOME_OPENING: readonly DocBlock[] = [
  { id: 'home-hero', kind: 'heading', level: 1, text: 'Small-batch coffee, roasted every Tuesday' },
  { id: 'home-intro', kind: 'text', text: 'We roast a few coffees at a time in our shop on Mill Lane, and send them out the same week, so every bag arrives at its best.' },
  { id: 'home-cta', kind: 'buttons', labels: ['Shop coffee', 'Visit us'] },
  { ...(HOME_HERO[1] as DocBlock & { kind: 'image' }), aspect: [16, 9], beside: undefined },
].map((b) => JSON.parse(JSON.stringify(b)) as DocBlock);

export const BLOCK_FIXES: readonly BlockFix[] = [
  { page: 'home', from: OLD_HOME_OPENING, to: HOME_HERO, tone: { from: 'home-hero', to: START_SECTION } },
];

/** JSON with sorted keys, so a block read back from storage compares equal to the literal it was saved from. */
const canonical = (value: unknown): string => JSON.stringify(value, (_k, v: unknown) =>
  v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v);
const same = (a: unknown, b: unknown): boolean => canonical(a) === canonical(b);

function applyBlockFix(doc: EditorDoc, fix: BlockFix): EditorDoc {
  const at = doc.blocks.findIndex((b) => b.id === fix.from[0]?.id);
  if (at < 0 || !same(doc.blocks.slice(at, at + fix.from.length), fix.from)) return doc;
  const blocks = [...doc.blocks.slice(0, at), ...fix.to, ...doc.blocks.slice(at + fix.from.length)];
  const tone = fix.tone && doc.tones?.[fix.tone.from];
  if (!fix.tone || tone === undefined) return { ...doc, blocks };
  const { [fix.tone.from]: _old, ...tones } = doc.tones ?? {};
  return { ...doc, blocks, tones: { ...tones, [fix.tone.to]: tone } };
}

function applyFix(doc: EditorDoc, fix: TextFix): EditorDoc {
  const blocks = doc.blocks.map((block) => {
    if (block.id !== fix.block) return block;
    const value: unknown = (block as unknown as Record<string, unknown>)[fix.field];
    return JSON.stringify(value) === JSON.stringify(fix.from) ? ({ ...block, [fix.field]: fix.to } as typeof block) : block;
  });
  return blocks.every((b, i) => b === doc.blocks[i]) ? doc : { ...doc, blocks };
}

/** The stored starter pages that still hold old starter text, with that text replaced. */
export function fixedStarterPages(store: PageStore): EditorDoc[] {
  const pages = [...new Set([...STARTER_FIXES, ...BLOCK_FIXES].map((f) => f.page))];
  return pages.flatMap((id) => {
    const stored = store.load(id);
    if (!stored) return [];
    const texts = STARTER_FIXES.filter((f) => f.page === id).reduce(applyFix, stored);
    const next = BLOCK_FIXES.filter((f) => f.page === id).reduce(applyBlockFix, texts);
    return next === stored ? [] : [next];
  });
}
