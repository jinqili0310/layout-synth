/** Seeded random pages within the SPEC 2.4 limits, for search and verifier tests. */
import type { Block, Heuristic, LayoutPage } from '../src/index';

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

const WORDS = ['a', 'of', 'the', 'neat', 'grid', 'layout', 'merchant', 'storefront', 'Typography,', 'scale.', 'WWW', 'iii', '¿qué?', 'ÆØÅ', 'minimum-cost'];

function pick<T>(next: () => number, items: readonly T[]): T {
  const item = items[Math.floor(next() * items.length)];
  if (item === undefined) throw new Error('pick from an empty list');
  return item;
}

export function randomWords(next: () => number, count: number): string {
  return Array.from({ length: count }, () => pick(next, WORDS)).join(' ');
}

const ASPECTS: readonly [number, number][] = [[4, 3], [3, 2], [16, 9], [1, 1], [2, 1], [4, 1], [21, 9], [5, 4], [9973, 2500]];

function randomImage(next: () => number, id: string): Block {
  if (next() < 0.15) return { id, kind: 'image', src: `${id}.jpg`, aspect: [3, 4], cropTolerance: 34 + Math.floor(next() * 17) };
  const bounds = next() < 0.2 ? { minWidth: Math.floor(next() * 225), maxWidth: 720 + Math.floor(next() * 600) } : {};
  const cropTolerance = next() < 0.5 ? {} : { cropTolerance: 10 + Math.floor(next() * 41) };
  return { id, kind: 'image', src: `${id}.jpg`, aspect: pick(next, ASPECTS), ...cropTolerance, ...bounds };
}

function randomBlock(next: () => number, i: number, maxWords: number): Block {
  const id = `b${i}`;
  const roll = next();
  if (roll < 0.1) return { id, kind: 'heading', level: 1 + Math.floor(next() * 3), text: randomWords(next, 1 + Math.floor(next() * 8)) };
  if (roll < 0.45) return randomImage(next, id);
  const bounds = next() < 0.15 ? { minWidth: Math.floor(next() * 225) } : {};
  return { id, kind: 'text', text: randomWords(next, 1 + Math.floor(next() * maxWords)), ...bounds };
}

export function randomPage(seed: number, blockCount: number, maxWords: number, heuristic: Heuristic): LayoutPage {
  const next = seededRandom(seed);
  return { format: 'layout-page/1', heuristic, blocks: Array.from({ length: blockCount }, (_, i) => randomBlock(next, i, maxWords)) };
}

export const HEURISTICS: readonly Heuristic[] = [
  { kind: 'golden' },
  ...(['minor-third', 'major-third', 'perfect-fourth', 'augmented-fourth', 'perfect-fifth'] as const).map((ratio): Heuristic => ({ kind: 'modular', ratio })),
];
