/** A seeded random page within the input limits, for performance tests. */
import type { Block, Composition, Heuristic, Page } from '../src/types';

export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WORDS = ['layout', 'neat', 'grid', 'a', 'of', 'the', 'storefront', 'merchant', 'golden', 'ratio', 'box', 'row', 'Typography,', 'scale.', 'width', 'image'];

/** Short words, well inside the 6.5 em limit of a hero title's words in every font (SPEC 2.4). */
const TITLE_WORDS = ['Make', 'it', 'neat', 'grid', 'ratio', 'row'];
const COMPOSITIONS: Composition[] = ['calm', 'lively', 'daring'];

function pick<T>(next: () => number, from: readonly T[], fallback: T): T {
  return from[Math.floor(next() * from.length)] ?? fallback;
}

function words(next: () => number, count: number, from: readonly string[] = WORDS): string {
  return Array.from({ length: count }, () => pick(next, from, 'x')).join(' ');
}

/** An optional flag: absent, false or true, so a block may follow or override its composition. */
function flag(next: () => number): boolean | undefined {
  const roll = next();
  return roll < 1 / 3 ? undefined : roll < 2 / 3;
}

function randomImage(next: () => number, i: number): Block {
  const ad = 1 + Math.floor(next() * 40);
  const an = ad + Math.floor(next() * (3 * ad + 1));
  const bleed = flag(next);
  const slant = flag(next);
  const caption = next() < 0.3 ? { caption: words(next, 1 + Math.floor(next() * 15)) } : {};
  return {
    id: `b${i}`, kind: 'image', src: `img${i}.jpg`, aspect: [an, ad], cropTolerance: 10 + Math.floor(next() * 41), ...caption,
    ...(bleed === undefined ? {} : { bleed }), ...(slant === undefined ? {} : { slant }),
  };
}

function randomHero(next: () => number, i: number, maxWords: number): Block {
  const text = next() < 0.5 ? { text: words(next, 1 + Math.floor(next() * Math.min(maxWords, 60))) } : {};
  const labels = Array.from({ length: Math.floor(next() * 4) }, () => pick(next, TITLE_WORDS, 'Go'));
  return { id: `b${i}`, kind: 'hero', title: words(next, 1 + Math.floor(next() * 8), TITLE_WORDS), ...text, labels };
}

function randomBlock(next: () => number, i: number, maxWords: number): Block {
  const roll = next();
  const variant = next() < 0.5 ? { variant: Math.floor(next() * 4) } : {};
  if (roll < 0.1) return { id: `b${i}`, kind: 'heading', level: 1 + Math.floor(next() * 3), text: words(next, 1 + Math.floor(next() * 8)), ...variant };
  if (roll < 0.4) return { ...randomImage(next, i), ...variant };
  if (roll < 0.45) return { ...randomHero(next, i, maxWords), ...variant };
  return { id: `b${i}`, kind: 'text', text: words(next, 1 + Math.floor(next() * maxWords)), ...variant };
}

/** A page of random text, heading, image and hero blocks, in a random composition. */
export function randomPage(seed: number, blockCount: number, maxWords: number, heuristic: Heuristic): Page {
  const next = seededRandom(seed);
  const composition = pick(next, COMPOSITIONS, 'calm');
  const blocks = Array.from({ length: blockCount }, (_, i) => randomBlock(next, i, maxWords));
  return { format: 'layout-page/1', heuristic, composition, blocks };
}
