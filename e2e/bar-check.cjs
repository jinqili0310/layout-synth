/**
 * Checks shared by the menu bar e2e scripts (builder-07-navbar, builder-07-logo).
 */

/** In the page: what overflows the menu bar's box, is clipped, or overlaps another mark in it (its logo box too). */
function barOverflow() {
  const box = document.querySelector('[data-testid=page] .lp-box[data-block="site-top"]');
  if (!box) return ['no menu bar'];
  const outer = box.getBoundingClientRect();
  const marks = [...box.querySelectorAll('.lc-chip, .lc-nav-toggle, .lc-mark')].map((el) => ({ cls: el.className, r: el.getBoundingClientRect(), wide: el.scrollWidth > el.clientWidth + 1 }));
  const out = [];
  for (const m of marks) {
    if (m.r.left < outer.left - 1 || m.r.right > outer.right + 1 || m.r.top < outer.top - 1 || m.r.bottom > outer.bottom + 1) out.push(`${m.cls} outside`);
    if (m.wide && !m.cls.includes('lc-mark')) out.push(`${m.cls} clipped`);
  }
  marks.forEach((a, i) => marks.slice(i + 1).forEach((b) => {
    const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
    const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (x > 1 && y > 1) out.push(`${a.cls} overlaps ${b.cls}`);
  }));
  return out;
}

/** The WCAG contrast of two computed rgb() colours. */
function contrastOf(a, b) {
  const lum = (rgb) => {
    const [r, g, bl] = rgb.match(/\d+(\.\d+)?/g).slice(0, 3).map((v) => {
      const s = Number(v) / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

module.exports = { barOverflow, contrastOf };
