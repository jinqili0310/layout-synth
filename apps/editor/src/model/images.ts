/**
 * Image rules of SPEC 2.4 as the editor needs them: an aspect from pixel sizes, whether it is allowed, and the
 * crop tolerances that keep it valid (a portrait image must be croppable to a square).
 */
import { LIMITS } from './limits';

export type Aspect = [number, number];

function gcd(a: number, b: number): number {
  let x = a;
  let y = b;
  while (y !== 0) [x, y] = [y, x % y];
  return x;
}

/** The aspect of a width x height image in lowest terms, each term at most the limit (rounded if needed). */
export function aspectOf(width: number, height: number): Aspect {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const factor = Math.max(1, Math.ceil(Math.max(w, h) / LIMITS.image.aspectTermMax));
  const an = Math.max(1, Math.round(w / factor));
  const ad = Math.max(1, Math.round(h / factor));
  const d = gcd(an, ad);
  return [an / d, ad / d];
}

/** Why the aspect is not allowed, or undefined. */
export function aspectProblem([an, ad]: Aspect): string | undefined {
  const [minN, minD] = LIMITS.image.minAspect;
  const [maxN, maxD] = LIMITS.image.maxAspect;
  if (an * minD < minN * ad) return `This image is ${an}:${ad}, taller than ${minN}:${minD}. Images may be from ${minN}:${minD} (portrait) to ${maxN}:${maxD} (panorama).`;
  if (an * maxD > maxN * ad) return `This image is ${an}:${ad}, wider than ${maxN}:${maxD}. Images may be from ${minN}:${minD} (portrait) to ${maxN}:${maxD} (panorama).`;
  return undefined;
}

/** The crop tolerances (percent) allowed for the aspect: at least enough to crop it to a square. */
export function cropRange([an, ad]: Aspect): { min: number; max: number } {
  const [lo, hi] = LIMITS.image.cropToleranceRange;
  const square = Math.ceil((100 * ad - 100 * an) / an);
  return { min: Math.max(lo, square), max: hi };
}

/** The default tolerance when it is allowed, otherwise the smallest allowed one. */
export function defaultCropTolerance(aspect: Aspect): number | undefined {
  const { min } = cropRange(aspect);
  return min <= LIMITS.image.cropToleranceDefault ? undefined : min;
}
