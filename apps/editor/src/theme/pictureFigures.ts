/** The plinth and portrait scenes of the placeholder pictures (pictures.ts). */
import { between, circle, ellipse, path, pick, polygon, pt, rect, type Canvas } from './pictureShapes';

/** The shapes of a product standing on `base`, and the top of the tallest one. */
interface Item {
  shapes: string[];
  top: number;
}

type Product = (c: Canvas, cx: number, base: number, s: number) => Item;

const bottle: Product = (c, cx, base, s) => {
  const bw = s * between(c.rnd, 0.06, 0.085);
  const nw = bw * 0.36;
  const body = base - s * between(c.rnd, 0.18, 0.24);
  const shoulder = body - bw * 0.8;
  const neck = shoulder - s * between(c.rnd, 0.06, 0.09);
  const cap = neck - s * 0.04;
  const d = `M${pt(cx - bw, base)}L${pt(cx - bw, body)}Q${pt(cx - bw, shoulder)} ${pt(cx - nw, shoulder)}`
    + `L${pt(cx - nw, neck)}L${pt(cx + nw, neck)}L${pt(cx + nw, shoulder)}Q${pt(cx + bw, shoulder)} ${pt(cx + bw, body)}L${pt(cx + bw, base)}Z`;
  const label = rect(cx - bw * 0.7, base - (base - body) * 0.75, bw * 1.4, (base - body) * 0.4, c.p.far);
  return { shapes: [path(d, c.p.near), rect(cx - nw * 1.2, cap, nw * 2.4, neck - cap + 1, c.p.sun), label], top: cap };
};

const vase: Product = (c, cx, base, s) => {
  const ph = s * between(c.rnd, 0.28, 0.38);
  const belly = s * between(c.rnd, 0.1, 0.14);
  const [foot, neck, lip] = [belly * 0.55, belly * 0.4, belly * 0.6];
  const top = base - ph;
  const d = `M${pt(cx - foot, base)}C${pt(cx - belly, base - ph * 0.15)} ${pt(cx - belly, base - ph * 0.6)} ${pt(cx - neck, top + ph * 0.18)}`
    + `L${pt(cx - lip, top)}L${pt(cx + lip, top)}L${pt(cx + neck, top + ph * 0.18)}`
    + `C${pt(cx + belly, base - ph * 0.6)} ${pt(cx + belly, base - ph * 0.15)} ${pt(cx + foot, base)}Z`;
  return { shapes: [path(d, c.p.near), circle(cx, base - ph * 0.4, belly * 0.3, c.p.far)], top };
};

const box: Product = (c, cx, base, s) => {
  const bw = s * between(c.rnd, 0.22, 0.3);
  const bh = s * between(c.rnd, 0.16, 0.24);
  const lid = s * 0.045;
  const top = base - bh - lid;
  return {
    shapes: [
      rect(cx - bw / 2, base - bh, bw, bh, c.p.near),
      rect(cx - bw * 0.54, top, bw * 1.08, lid, c.p.sun),
      rect(cx - bw * 0.3, base - bh * 0.7, bw * 0.6, bh * 0.36, c.p.far),
    ],
    top,
  };
};

const ball: Product = (c, cx, base, s) => {
  const r = s * between(c.rnd, 0.11, 0.15);
  return { shapes: [circle(cx, base - r, r, c.p.near), circle(cx - r * 0.35, base - r * 1.35, r * 0.25, c.p.far)], top: base - 2 * r };
};

/** An arch, a disc or a panel behind the subject, standing on `floor`. */
function backdrop(c: Canvas, cx: number, floor: number, top: number, s: number): string {
  const hw = s * between(c.rnd, 0.28, 0.38);
  const kind = Math.floor(c.rnd() * 3);
  const high = Math.max(c.h * 0.05, top - s * between(c.rnd, 0.06, 0.14));
  if (kind === 1) return circle(cx, (high + floor) / 2, Math.min(hw * 1.2, (floor - high) * 0.6), c.p.far);
  if (kind === 2) return rect(cx - hw, high, hw * 2, floor - high, c.p.far);
  const spring = Math.min(high + hw, floor);
  return path(`M${pt(cx - hw, floor)}L${pt(cx - hw, spring)}A${pt(hw, hw)} 0 0 1 ${pt(cx + hw, spring)}L${pt(cx + hw, floor)}Z`, c.p.far);
}

/** A box or a cylinder whose top is at `top`. */
function stand(c: Canvas, cx: number, top: number, pw: number, ph: number): string[] {
  const body = rect(cx - pw / 2, top, pw, ph, c.p.sun);
  if (c.rnd() < 0.5) return [body];
  const ry = pw * 0.12;
  return [body, ellipse(cx, top, pw / 2, ry, c.p.sun), ellipse(cx, top + ph, pw / 2, ry, c.p.sun)];
}

/** A product on a plinth, in front of a backdrop, on a floor. */
export function plinth(c: Canvas): string[] {
  const { w, h, rnd, p } = c;
  const s = Math.min(w * 0.9, h * 1.15);
  const floor = h * between(rnd, 0.78, 0.84);
  const cx = w * between(rnd, 0.38, 0.62);
  const pw = s * between(rnd, 0.36, 0.46);
  const ph = s * between(rnd, 0.13, 0.18);
  const item = pick(rnd, [bottle, vase, box, ball])(c, cx, floor - ph, s);
  return [
    backdrop(c, cx, floor, item.top, s),
    rect(0, floor, w, h - floor, p.near),
    rect(0, floor, w, Math.max(1, s * 0.012), p.far),
    ...stand(c, cx, floor - ph, pw, ph),
    ...item.shapes,
  ];
}

/** A head-and-shoulders silhouette with a collar, in front of a backdrop. */
export function portrait(c: Canvas): string[] {
  const { w, h, rnd, p } = c;
  const s = Math.min(w, h) * 1.1;
  const cx = w * between(rnd, 0.4, 0.6);
  const r = s * between(rnd, 0.13, 0.16);
  const cy = Math.min(h - s * 0.68, h * 0.3) + r;
  const shoulders = cy + r + s * between(rnd, 0.04, 0.08);
  const sw = s * between(rnd, 0.34, 0.4);
  const k = s * 0.14;
  const nw = r * 0.45;
  const body = `M${pt(cx - sw, h)}L${pt(cx - sw, shoulders + k)}Q${pt(cx - sw, shoulders)} ${pt(cx - sw + k, shoulders)}`
    + `L${pt(cx + sw - k, shoulders)}Q${pt(cx + sw, shoulders)} ${pt(cx + sw, shoulders + k)}L${pt(cx + sw, h)}Z`;
  return [
    backdrop(c, cx, h, cy - r, s),
    rect(cx - nw, cy, nw * 2, shoulders - cy + 1, p.near),
    path(body, p.near),
    polygon([[cx - nw * 1.4, shoulders], [cx + nw * 1.4, shoulders], [cx, shoulders + s * between(rnd, 0.08, 0.12)]], p.sun),
    circle(cx, cy, r, p.near),
  ];
}
