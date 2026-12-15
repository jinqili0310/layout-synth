/**
 * Starter text that a later version had to change, rewritten in a browser that still has the old text (landing.ts).
 * G4 checks every width limit in every Look font, and these labels are wider than 9 em in one of them.
 * A fix applies only while the block still holds the starter's own old value, so a user's edit is never touched.
 */
import type { EditorDoc } from './doc';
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
  { page: 'gifts', block: 'gifts-wrap', field: 'items', from: ['Free gift wrapping', 'A handwritten note', 'Sent any day'], to: ['Free gift wrapping', 'A written note', 'Sent any day'] },
];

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
  const pages = [...new Set(STARTER_FIXES.map((f) => f.page))];
  return pages.flatMap((id) => {
    const stored = store.load(id);
    if (!stored) return [];
    const next = STARTER_FIXES.filter((f) => f.page === id).reduce(applyFix, stored);
    return next === stored ? [] : [next];
  });
}
