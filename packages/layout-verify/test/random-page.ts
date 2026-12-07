/** A seeded random page within the input limits, for performance tests. */
import type { Block, Heuristic, Page } from '../src/types';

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

function words(next: () => number, count: number): string {
  return Array.from({ length: count }, () => WORDS[Math.floor(next() * WORDS.length)] ?? 'x').join(' ');
}

function randomBlock(next: () => number, i: number, maxWords: number): Block {
  const roll = next();
  if (roll < 0.1) return { id: `b${i}`, kind: 'heading', level: 1 + Math.floor(next() * 3), text: words(next, 1 + Math.floor(next() * 8)) };
  if (roll < 0.4) {
    const ad = 1 + Math.floor(next() * 40);
    const an = ad + Math.floor(next() * (3 * ad + 1));
    return { id: `b${i}`, kind: 'image', src: `img${i}.jpg`, aspect: [an, ad], cropTolerance: 10 + Math.floor(next() * 41) };
  }
  return { id: `b${i}`, kind: 'text', text: words(next, 1 + Math.floor(next() * maxWords)) };
}

export function randomPage(seed: number, blockCount: number, maxWords: number, heuristic: Heuristic): Page {
  const next = seededRandom(seed);
  return { format: 'layout-page/1', heuristic, blocks: Array.from({ length: blockCount }, (_, i) => randomBlock(next, i, maxWords)) };
}
