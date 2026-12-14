/** The landscape, sun, geometric, waves and blobs scenes of the placeholder pictures (pictures.ts). */
import {
  between, blob, circle, clamp, hills, path, pick, polygon, rect, shuffle, wave, type Canvas,
} from './pictureShapes';

/** How many hill crests fit across: more on wide pictures. */
function crests(c: Canvas): number {
  return clamp(Math.round((c.w / c.h) * 2), 2, 8) + Math.floor(c.rnd() * 2);
}

export function landscape(c: Canvas): string[] {
  const { w, h, m, rnd, p } = c;
  const n = crests(c);
  return [
    circle(w * between(rnd, 0.15, 0.85), h * between(rnd, 0.16, 0.3), m * between(rnd, 0.06, 0.1), p.sun),
    path(hills(c, h * between(rnd, 0.5, 0.58), h * 0.16, n), p.far),
    path(hills(c, h * between(rnd, 0.7, 0.78), h * 0.12, n + 1), p.near),
  ];
}

export function sun(c: Canvas): string[] {
  const { w, h, m, rnd, p } = c;
  const r = m * between(rnd, 0.26, 0.36);
  const cx = w * between(rnd, 0.32, 0.68);
  const n = crests(c);
  return [
    circle(cx, h * between(rnd, 0.56, 0.64), r, p.sun),
    path(hills(c, h * 0.7, h * 0.1, n), p.far),
    path(hills(c, h * 0.86, h * 0.07, n + 1), p.near),
  ];
}

export function waves(c: Canvas): string[] {
  const { w, h, m, rnd, p } = c;
  const bands = 3 + Math.floor(rnd() * 2);
  const top = h * between(rnd, 0.38, 0.48);
  const gap = (h * 0.92 - top) / bands;
  const colours = shuffle(rnd, [p.far, p.near, p.sun]);
  const out = [circle(w * between(rnd, 0.2, 0.8), h * 0.2, m * between(rnd, 0.07, 0.1), p.sun)];
  for (let i = 0; i < bands; i++) {
    const length = m * between(rnd, 0.3, 0.55);
    out.push(path(wave(c, top + i * gap, gap * between(rnd, 0.25, 0.45), length), colours[i % 3] ?? p.far));
  }
  return out;
}

export function blobs(c: Canvas): string[] {
  const { w, h, m, rnd, p } = c;
  const n = 3 + Math.floor(rnd() * 3);
  const wide = w >= h;
  const spacing = (wide ? w : h) / n;
  const colours = shuffle(rnd, [p.far, p.near, p.sun]);
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const along = (i + 0.5) * spacing + between(rnd, -0.2, 0.2) * spacing;
    const across = between(rnd, 0.35, 0.65) * (wide ? h : w);
    const r = between(rnd, 0.6, 1) * Math.min(m * 0.32, spacing * 0.8);
    const fill = colours[i] ?? pick(rnd, colours);
    out.push(path(wide ? blob(c, along, across, r) : blob(c, across, along, r), fill));
  }
  return out;
}

type Tile = (c: Canvas, x: number, y: number, s: number, fill: string) => string;

/** A quarter disc in one corner of the tile. */
const quarter: Tile = (c, x, y, s, fill) => {
  const dx = c.rnd() < 0.5 ? 1 : -1;
  const dy = c.rnd() < 0.5 ? 1 : -1;
  const cx = dx > 0 ? x : x + s;
  const cy = dy > 0 ? y : y + s;
  const sweep = dx * dy > 0 ? 1 : 0;
  return path(`M${cx} ${cy}L${cx + dx * s} ${cy}A${s} ${s} 0 0 ${sweep} ${cx} ${cy + dy * s}Z`, fill);
};

/** A half disc standing on one side of the tile. */
const half: Tile = (c, x, y, s, fill) => {
  const corners: [number, number][] = [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];
  const i = Math.floor(c.rnd() * 4);
  const [x1, y1] = corners[i] ?? [x, y];
  const [x2, y2] = corners[(i + 1) % 4] ?? [x + s, y];
  return path(`M${x1} ${y1}A${s / 2} ${s / 2} 0 0 0 ${x2} ${y2}Z`, fill);
};

/** Half of the tile cut along a diagonal. */
const triangle: Tile = (c, x, y, s, fill) => {
  const corners: [number, number][] = [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];
  const skip = Math.floor(c.rnd() * 4);
  return polygon(corners.filter((_, i) => i !== skip), fill);
};

const disc: Tile = (_c, x, y, s, fill) => circle(x + s / 2, y + s / 2, s * 0.36, fill);
const square: Tile = (_c, x, y, s, fill) => rect(x + s * 0.25, y + s * 0.25, s * 0.5, s * 0.5, fill);
const TILES: readonly Tile[] = [quarter, half, triangle, disc, square];

/** Tiles on a grid of square cells; every tile has a background and one shape in another colour. */
export function geometric(c: Canvas): string[] {
  const { w, h, rnd, p } = c;
  const rows = h >= w ? 3 : 2;
  const cols = clamp(Math.round((w / h) * rows), 1, 8);
  const s = Math.round(Math.min(w / cols, h / rows));
  const x0 = Math.round((w - s * cols) / 2);
  const y0 = Math.round((h - s * rows) / 2);
  const order = shuffle(rnd, [p.sky, p.far, p.near, p.sun]);
  const out: string[] = [];
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const x = x0 + k * s;
      const y = y0 + r * s;
      const ground = order[(r * cols + k + r) % 4] ?? p.sky;
      if (ground !== p.sky) out.push(rect(x, y, s, s, ground));
      const others = order.filter((f) => f !== ground);
      out.push(pick(rnd, TILES)(c, x, y, s, pick(rnd, others.length > 0 ? others : order)));
    }
  }
  return out;
}
