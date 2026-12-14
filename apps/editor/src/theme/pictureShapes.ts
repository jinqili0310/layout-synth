/** Flat SVG primitives, smooth outlines and a seeded generator for the placeholder pictures (pictures.ts). */
import type { PicturePalette } from './pictures';

/** A seeded generator of numbers in [0, 1). */
export type Rng = () => number;

/** What a scene draws on: the view box, its shorter side, the generator and the palette. */
export interface Canvas {
  w: number;
  h: number;
  m: number;
  rnd: Rng;
  p: PicturePalette;
}

/** mulberry32: a small 32-bit seeded generator. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function between(rnd: Rng, lo: number, hi: number): number {
  return lo + rnd() * (hi - lo);
}

export function pick<T>(rnd: Rng, items: readonly T[]): T {
  const item = items[Math.floor(rnd() * items.length)];
  if (item === undefined) throw new Error('pick: no items');
  return item;
}

/** The items in a seeded order (Fisher-Yates). */
export function shuffle<T>(rnd: Rng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const a = out[i];
    const b = out[j];
    if (a === undefined || b === undefined) continue;
    out[i] = b;
    out[j] = a;
  }
  return out;
}

export function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

/** A number with at most one decimal. */
export function num(x: number): string {
  return String(Math.round(x * 10) / 10);
}

export function pt(x: number, y: number): string {
  return `${num(x)} ${num(y)}`;
}

export function rect(x: number, y: number, w: number, h: number, fill: string): string {
  return `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" fill="${fill}"/>`;
}

export function circle(cx: number, cy: number, r: number, fill: string): string {
  return `<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(r)}" fill="${fill}"/>`;
}

export function ellipse(cx: number, cy: number, rx: number, ry: number, fill: string): string {
  return `<ellipse cx="${num(cx)}" cy="${num(cy)}" rx="${num(rx)}" ry="${num(ry)}" fill="${fill}"/>`;
}

export function path(d: string, fill: string): string {
  return `<path d="${d}" fill="${fill}"/>`;
}

export function polygon(points: readonly (readonly [number, number])[], fill: string): string {
  return `<polygon points="${points.map(([x, y]) => `${num(x)},${num(y)}`).join(' ')}" fill="${fill}"/>`;
}

/** A band from the bottom edge up to rolling hills around `base`, alternating crests and dips. */
export function hills(c: Canvas, base: number, amp: number, segments: number): string {
  const step = c.w / segments;
  const up = c.rnd() < 0.5 ? 0 : 1;
  const heightAt = (i: number): number => base - amp * (i % 2 === up ? between(c.rnd, 0.4, 1) : between(c.rnd, -0.4, 0.1));
  let y = heightAt(0);
  let d = `M0 ${num(c.h)}L${pt(0, y)}`;
  for (let i = 1; i <= segments; i++) {
    const next = heightAt(i);
    const x = i * step;
    d += `C${pt(x - step / 2, y)} ${pt(x - step / 2, next)} ${pt(x, next)}`;
    y = next;
  }
  return `${d}L${pt(c.w, c.h)}Z`;
}

/** A band from the bottom edge up to a sine-like wave around `base` (quadratic curves). */
export function wave(c: Canvas, base: number, amp: number, length: number): string {
  const half = Math.max(4, length / 2);
  let x = -between(c.rnd, 0, 2 * half);
  const start = x;
  let d = `M${pt(x, c.h)}L${pt(x, base)}Q${pt(x + half / 2, base - amp)} ${pt(x + half, base)}`;
  x += half;
  while (x < c.w) {
    x += half;
    d += `T${pt(x, base)}`;
  }
  return `${d}L${pt(x, c.h)}L${pt(start, c.h)}Z`;
}

/** A closed smooth outline through the points (Catmull-Rom as cubic curves). */
export function smoothClosed(points: readonly (readonly [number, number])[]): string {
  const n = points.length;
  const at = (i: number): readonly [number, number] => points[((i % n) + n) % n] ?? [0, 0];
  let d = `M${pt(...at(0))}`;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = at(i - 1);
    const [x1, y1] = at(i);
    const [x2, y2] = at(i + 1);
    const [x3, y3] = at(i + 2);
    d += `C${pt(x1 + (x2 - x0) / 6, y1 + (y2 - y0) / 6)} ${pt(x2 - (x3 - x1) / 6, y2 - (y3 - y1) / 6)} ${pt(x2, y2)}`;
  }
  return `${d}Z`;
}

/** An organic blob of radius about `r` around (cx, cy). */
export function blob(c: Canvas, cx: number, cy: number, r: number): string {
  const n = 6 + Math.floor(c.rnd() * 3);
  const turn = c.rnd() * Math.PI * 2;
  const points: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * Math.PI * 2;
    const k = between(c.rnd, 0.78, 1.12);
    points.push([cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k]);
  }
  return smoothClosed(points);
}
