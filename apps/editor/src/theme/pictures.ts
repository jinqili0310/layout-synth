/**
 * Placeholder pictures: deterministic, seeded, flat SVG illustrations drawn in four colours of the section's theme.
 * An image block whose `src` is `picture:<scene>:<seed>` shows one of them instead of a file.
 */
import { plinth, portrait } from './pictureFigures';
import { blobs, geometric, landscape, sun, waves } from './pictureScenes';
import { mulberry32, rect, type Canvas } from './pictureShapes';
import { bags, beans, cup, shopfront } from './pictureSubjects';

type RandomScene = 'landscape' | 'sun' | 'geometric' | 'waves' | 'blobs' | 'plinth' | 'portrait';
/** Scenes of a subject (pictureSubjects.ts): only ever named by a source, never drawn at random. */
export type SubjectScene = 'cup' | 'beans' | 'bags' | 'shopfront';
export type Scene = RandomScene | SubjectScene;

/** The scenes `pictureFor` and "Shuffle" pick from. */
export const SCENES: readonly Scene[] = ['landscape', 'sun', 'geometric', 'waves', 'blobs', 'plinth', 'portrait'];
export const SUBJECT_SCENES: readonly SubjectScene[] = ['cup', 'beans', 'bags', 'shopfront'];

/** Four hex colours (#rrggbb lowercase) from the section's theme scheme. */
export interface PicturePalette {
  sky: string;
  far: string;
  near: string;
  sun: string;
}

export const PICTURE_PREFIX = 'picture:';

const WIDTH = 480;
const SEED_LIMIT = 2 ** 32;
const HEX = /^#[0-9a-fA-F]{6}$/;
const DRAW: Record<Scene, (c: Canvas) => string[]> = { landscape, sun, geometric, waves, blobs, plinth, portrait, cup, beans, bags, shopfront };

function isScene(value: string): value is Scene {
  return (SCENES as readonly string[]).includes(value) || isSubjectScene(value);
}

export function isSubjectScene(value: string): value is SubjectScene {
  return (SUBJECT_SCENES as readonly string[]).includes(value);
}

function isSeed(seed: number): boolean {
  return Number.isInteger(seed) && seed >= 0 && seed < SEED_LIMIT;
}

/** `picture:<scene>:<seed>`; seed is an integer 0..2^32-1. */
export function pictureSrc(scene: Scene, seed: number): string {
  if (!isScene(scene)) throw new Error(`Unknown picture scene "${String(scene)}".`);
  if (!isSeed(seed)) throw new Error(`A picture seed is an integer from 0 to 2^32-1, not ${seed}.`);
  return `${PICTURE_PREFIX}${scene}:${seed}`;
}

export function parsePictureSrc(src: string): { scene: Scene; seed: number } | undefined {
  const match = /^picture:([a-z]+):(0|[1-9][0-9]{0,9})$/.exec(src);
  const scene = match?.[1];
  const seed = Number(match?.[2]);
  if (scene === undefined || !isScene(scene) || !isSeed(seed)) return undefined;
  return { scene, seed };
}

export function isPictureSrc(src: string): boolean {
  return parsePictureSrc(src) !== undefined;
}

/** FNV-1a over the UTF-16 code units, then a final avalanche so nearby keys spread out. */
function hash(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193);
  return mix(h);
}

function mix(value: number): number {
  let h = value >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

function sceneAt(value: number): Scene {
  return SCENES[value % SCENES.length] ?? 'landscape';
}

/** A seed and scene from any string (e.g. a block id), deterministic. */
export function pictureFor(key: string): { scene: Scene; seed: number } {
  const seed = hash(key);
  return { scene: sceneAt(mix(seed ^ 0x9e3779b9)), seed };
}

/**
 * The next seed for "Shuffle": deterministic, different from `seed`, and also returns a scene (may change a random
 * scene; a subject scene keeps its subject).
 */
export function shuffled(scene: Scene, seed: number): { scene: Scene; seed: number } {
  let next = mix((seed + 0x9e3779b9) >>> 0);
  if (next === seed) next = (seed + 1) >>> 0;
  if (isSubjectScene(scene)) return { scene, seed: next };
  const index = SCENES.indexOf(scene);
  const change = mix(next) % 3 !== 0;
  return { scene: change ? sceneAt(index + 1 + (next % (SCENES.length - 1))) : scene, seed: next };
}

function checkInput(scene: Scene, seed: number, [an, ad]: readonly [number, number], palette: PicturePalette): void {
  if (!isScene(scene)) throw new Error(`Unknown picture scene "${String(scene)}".`);
  if (!isSeed(seed)) throw new Error(`A picture seed is an integer from 0 to 2^32-1, not ${seed}.`);
  if (!(an > 0 && ad > 0 && Number.isFinite(an) && Number.isFinite(ad))) throw new Error(`Bad picture aspect ${an}:${ad}.`);
  for (const name of ['sky', 'far', 'near', 'sun'] as const) {
    const value: unknown = palette[name];
    if (typeof value !== 'string' || !HEX.test(value)) throw new Error(`Picture colour "${name}" is not #rrggbb: ${String(value)}.`);
  }
}

/** The SVG markup: 480 wide, as tall as the aspect asks, a full-size sky rectangle first. */
export function pictureSvg(scene: Scene, seed: number, aspect: readonly [number, number], palette: PicturePalette): string {
  checkInput(scene, seed, aspect, palette);
  const [an, ad] = aspect;
  const w = WIDTH;
  const h = Math.max(1, Math.round((WIDTH * ad) / an));
  const canvas: Canvas = { w, h, m: Math.min(w, h), rnd: mulberry32(seed), p: palette };
  const body = [rect(0, 0, w, h, palette.sky), ...DRAW[scene](canvas)].join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" class="lp-pic" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice"`
    + ` width="100%" height="100%" aria-hidden="true" data-scene="${scene}" data-seed="${seed}">${body}</svg>`;
}
