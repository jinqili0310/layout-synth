/**
 * Subject scenes of the placeholder pictures (pictures.ts) for the coffee-shop starter site (docs/editor/starter.md):
 * a cup, a bowl of beans, bags on a shelf and a shop front. Each is drawn only in the four palette colours, from
 * the seed, like the other scenes; they are never picked at random, only named by a picture's source.
 */
import { between, circle, ellipse, path, polygon, pt, rect, type Canvas } from './pictureShapes';

/** A coffee bean lying along x or y, with its crease. */
function bean(c: Canvas, cx: number, cy: number, r: number, upright: boolean, fill: string, crease: string): string[] {
  const [rx, ry] = upright ? [r * 0.7, r] : [r, r * 0.7];
  const bend = r * 0.25;
  const d = upright
    ? `M${pt(cx, cy - r * 0.8)}Q${pt(cx + bend, cy)} ${pt(cx, cy + r * 0.8)}Q${pt(cx + bend * 0.4, cy)} ${pt(cx, cy - r * 0.8)}Z`
    : `M${pt(cx - r * 0.8, cy)}Q${pt(cx, cy - bend)} ${pt(cx + r * 0.8, cy)}Q${pt(cx, cy - bend * 0.4)} ${pt(cx - r * 0.8, cy)}Z`;
  return [ellipse(cx, cy, rx, ry, fill), path(d, crease)];
}

/** A cup of coffee on a saucer, steam rising, on a table, with a few beans beside it. */
export function cup(c: Canvas): string[] {
  const { w, h, rnd, p } = c;
  const s = Math.min(w * 0.8, h * 0.9);
  const table = h * between(rnd, 0.7, 0.78);
  const cx = w * between(rnd, 0.4, 0.6);
  const cw = s * between(rnd, 0.3, 0.36);
  const ch = s * between(rnd, 0.26, 0.32);
  const top = table - s * 0.05 - ch;
  const body = `M${pt(cx - cw, top)}L${pt(cx + cw, top)}L${pt(cx + cw * 0.86, table - s * 0.05 - ch * 0.3)}`
    + `Q${pt(cx + cw * 0.7, table - s * 0.05)} ${pt(cx, table - s * 0.05)}Q${pt(cx - cw * 0.7, table - s * 0.05)} ${pt(cx - cw * 0.86, table - s * 0.05 - ch * 0.3)}Z`;
  const hr = ch * 0.3;
  const steam: string[] = [];
  for (let i = 0; i < 3; i++) {
    const x = cx + cw * (i - 1) * 0.45 + s * between(rnd, -0.02, 0.02);
    steam.push(circle(x, top - s * (0.08 + 0.1 * i), s * (0.045 - 0.008 * i), p.sun));
    steam.push(circle(x + s * 0.03, top - s * (0.13 + 0.1 * i), s * (0.035 - 0.006 * i), p.sun));
  }
  const side = cx + cw * 1.9 < w ? 1 : -1;
  return [
    rect(0, table, w, h - table, p.far),
    circle(cx + cw * 0.9, top + ch * 0.35, hr, p.near),
    circle(cx + cw * 0.9, top + ch * 0.35, hr * 0.55, p.far),
    ellipse(cx, table - s * 0.03, cw * 1.45, s * 0.05, p.near),
    path(body, p.near),
    ellipse(cx, top, cw, s * 0.04, p.sun),
    ellipse(cx, top + s * 0.008, cw * 0.82, s * 0.028, p.far),
    ...steam,
    ...bean(c, cx + side * cw * 1.9, table + s * 0.06, s * 0.035, false, p.near, p.sun),
    ...bean(c, cx + side * cw * 2.25, table + s * 0.1, s * 0.035, true, p.near, p.sun),
  ];
}

/** A bowl heaped with beans on a counter, a few spilled in front. */
export function beans(c: Canvas): string[] {
  const { w, h, rnd, p } = c;
  const s = Math.min(w * 0.85, h * 1.1);
  const counter = h * between(rnd, 0.72, 0.8);
  const cx = w * between(rnd, 0.42, 0.58);
  const bw = s * between(rnd, 0.34, 0.4);
  const bh = s * 0.22;
  const rim = counter - bh;
  const r = s * 0.045;
  const heap: string[] = [ellipse(cx, rim, bw * 0.92, s * 0.09, p.near)];
  for (let i = 0; i < 7; i++) {
    const x = cx + bw * (i / 3 - 1) * 0.75;
    const y = rim - s * 0.03 - (i % 2) * r * 1.2 - (i === 3 ? r * 1.4 : 0);
    heap.push(...bean(c, x, y, r, i % 2 === 0, p.near, p.far));
  }
  const loose: string[] = [];
  for (let i = 0; i < 3; i++) {
    const x = cx + bw * between(rnd, 0.9, 1.4) * (i === 1 ? -1 : 1);
    loose.push(...bean(c, x, counter + s * between(rnd, 0.06, 0.12), r, rnd() < 0.5, p.near, p.sun));
  }
  const bowl = `M${pt(cx - bw, rim)}L${pt(cx + bw, rim)}Q${pt(cx + bw * 0.95, counter)} ${pt(cx, counter)}Q${pt(cx - bw * 0.95, counter)} ${pt(cx - bw, rim)}Z`;
  return [rect(0, counter, w, h - counter, p.far), ...heap, path(bowl, p.sun), ...loose];
}

/** A coffee bag with a folded top, a label and a bean on it. */
function bag(c: Canvas, cx: number, base: number, bw: number, bh: number): string[] {
  const { p } = c;
  const top = base - bh;
  const fold = bh * 0.14;
  return [
    rect(cx - bw / 2, top + fold, bw, bh - fold, p.near),
    polygon([[cx - bw / 2, top + fold], [cx - bw * 0.42, top], [cx + bw * 0.42, top], [cx + bw / 2, top + fold]], p.near),
    rect(cx - bw / 2, top + fold, bw, Math.max(1, bh * 0.025), p.far),
    rect(cx - bw * 0.34, top + bh * 0.38, bw * 0.68, bh * 0.36, p.sun),
    ...bean(c, cx, top + bh * 0.56, Math.min(bw, bh) * 0.12, true, p.near, p.sun),
  ];
}

/** Two or three bags of coffee on a shelf, against the wall. */
export function bags(c: Canvas): string[] {
  const { w, h, rnd, p } = c;
  const s = Math.min(w * 0.75, h * 1.1);
  const shelf = h * between(rnd, 0.76, 0.84);
  const count = w > s * 1.6 ? 3 : 2;
  const bw = s * between(rnd, 0.26, 0.32);
  const step = bw * 1.25;
  const start = w / 2 - (step * (count - 1)) / 2;
  const out = [rect(0, shelf, w, h - shelf, p.far), rect(0, shelf, w, Math.max(2, s * 0.03), p.sun)];
  for (let i = 0; i < count; i++) out.push(...bag(c, start + step * i, shelf, bw, s * between(rnd, 0.48, 0.6)));
  return out;
}

/** A shop front: wall, sign, striped awning, window and door, on the pavement. */
export function shopfront(c: Canvas): string[] {
  const { w, h, rnd, p } = c;
  const s = Math.min(w * 0.9, h * 1.2);
  const ground = h * between(rnd, 0.84, 0.9);
  const fw = Math.min(w * 0.86, s * 1.3);
  const left = w / 2 - fw / 2;
  const roof = Math.max(h * 0.04, ground - s * 0.82);
  const sign = roof + s * 0.08;
  const awning = sign + s * 0.14;
  const drop = s * 0.12;
  const stripes = 6;
  const sw = fw / stripes;
  const out = [rect(left, roof, fw, ground - roof, p.far), rect(left + fw * 0.15, sign, fw * 0.7, s * 0.1, p.near)];
  for (let i = 0; i < stripes; i++) {
    const fill = i % 2 === 0 ? p.near : p.sun;
    out.push(rect(left + sw * i, awning, sw, drop, fill), circle(left + sw * (i + 0.5), awning + drop, sw / 2, fill));
  }
  const base = awning + drop + sw / 2 + s * 0.04;
  const door = fw * 0.2;
  const doorX = left + fw * (rnd() < 0.5 ? 0.12 : 0.68);
  const winX = doorX < w / 2 ? doorX + door + fw * 0.06 : left + fw * 0.08;
  out.push(rect(doorX, base, door, ground - base, p.near), circle(doorX + door * 0.8, (base + ground) / 2, Math.max(1.5, s * 0.012), p.sun));
  out.push(rect(winX, base, fw * 0.48, (ground - base) * 0.7, p.sky), rect(winX, base + (ground - base) * 0.62, fw * 0.48, (ground - base) * 0.08, p.near));
  out.push(rect(0, ground, w, h - ground, p.near));
  return out;
}
