/**
 * Reads the "Back to top" button of a previewed or downloaded page for builder-07-back-to-top.cjs, independently of
 * the editor: where it is, whether it shows, its label, and its contrast over the section colour under it, from
 * docs/editor/themes.json and the page's own layout record (its frame's margin at the drawn width).
 */

/** Runs in the page: everything it needs is passed in. */
function probe(themes) {
  const el = document.querySelector('button.lp-top');
  if (!el) return { missing: true, hidden: true };
  const cs = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  const rgb = (s) => (/rgba?\(([^)]+)\)/.exec(s)?.[1] ?? '0,0,0').split(',').slice(0, 3).map((n) => parseFloat(n));
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lum = (c) => {
    const [R, G, B] = c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * R + 0.7152 * G + 0.0722 * B;
  };
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const root = document.getElementById('page');
  const pack = themes.packs.find((p) => p.id === root.dataset.theme);
  const w = Number(root.dataset.width);
  const data = JSON.parse(document.getElementById('page-data').textContent);
  const frame = data.layout.frames.find((f) => f.from <= w && w <= f.to)?.frame;
  const points = [[r.left - 4, r.top + r.height / 2], [r.right + 4, r.top + r.height / 2], [r.left + r.width / 2, r.top - 4], [r.left + r.width / 2, r.bottom + 4]];
  const tones = new Set();
  for (const [x, y] of points) {
    if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
    const toned = document.elementsFromPoint(x, y).filter((e) => !el.contains(e)).map((e) => e.closest('[data-tone]')).find(Boolean);
    tones.add(toned ? toned.dataset.tone : 'background');
  }
  const fill = rgb(cs.backgroundColor);
  const ring = rgb(cs.boxShadow);
  let edge = ratio(ring, fill);
  for (const tone of tones) {
    const bg = hex(pack.roles[themes.schemes[tone].bg]);
    edge = Math.min(edge, Math.max(ratio(fill, bg), ratio(ring, bg)));
  }
  const footers = [...root.querySelectorAll('[data-kind="footer"]')].map((n) => n.getBoundingClientRect());
  return {
    hidden: el.hidden || cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0,
    opacity: Number(cs.opacity),
    label: el.getAttribute('aria-label'),
    text: el.innerText.trim(),
    side: { left: r.left, right: innerWidth - r.right },
    bottom: innerHeight - r.bottom,
    margin: frame?.margin,
    labelContrast: Math.round(ratio(rgb(cs.color), fill) * 100) / 100,
    edgeContrast: Math.round(edge * 100) / 100,
    tones: [...tones],
    tone: [...tones].join('/'),
    footerClear: footers.every((f) => r.bottom <= f.top || r.top >= f.bottom || r.right <= f.left || r.left >= f.right),
  };
}

/** The button's state in a page or frame. */
function buttonState(target, themes) {
  return target.evaluate(probe, themes);
}

module.exports = { buttonState };
