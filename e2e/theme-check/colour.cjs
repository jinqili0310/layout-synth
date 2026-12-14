/**
 * Pure colour helpers for the independent theme check. Each function is self-contained apart from calls to the
 * others in this file, because check.cjs also sends their source into the browser (see check.cjs).
 */

/** '#rgb' or '#rrggbb' (any case) as lowercase '#rrggbb'; anything else gives null. */
function tcNormHex(value) {
  const s = String(value).trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  if (/^#[0-9a-f]{3}$/.test(s)) return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  return null;
}

/**
 * A CSS colour as { hex, alpha }: hex forms, 'transparent', and rgb()/rgba() in comma or space syntax (the forms
 * getComputedStyle gives for sRGB colours). Anything else (names, hsl(), color(), oklab()...) gives null.
 */
function tcParseColour(value) {
  const s = String(value).trim().toLowerCase();
  if (s === 'transparent') return { hex: '#000000', alpha: 0 };
  const hex = tcNormHex(s);
  if (hex) return { hex, alpha: 1 };
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[,/]\s*([\d.]+)(%?))?\s*\)$/.exec(s);
  if (!m) return null;
  const byte = (v) => Math.max(0, Math.min(255, Math.round(Number(v)))).toString(16).padStart(2, '0');
  let alpha = m[4] === undefined ? 1 : Number(m[4]);
  if (m[5] === '%') alpha /= 100;
  return { hex: `#${byte(m[1])}${byte(m[2])}${byte(m[3])}`, alpha };
}

/** WCAG 2.x relative luminance of a '#rrggbb' colour. */
function tcLuminance(hex) {
  const n = tcNormHex(hex);
  if (!n) throw new Error(`not a hex colour: ${hex}`);
  const channel = (i) => {
    const c = parseInt(n.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** WCAG 2.x contrast ratio of two hex colours, from 1 to 21. */
function tcContrast(hexA, hexB) {
  const a = tcLuminance(hexA);
  const b = tcLuminance(hexB);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

module.exports = { tcNormHex, tcParseColour, tcLuminance, tcContrast };
