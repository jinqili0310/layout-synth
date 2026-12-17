/**
 * Insets (R49, SPEC 5.4): how far drawn content sits from the edge of its own surface, read from the canvas in page
 * pixels (screen rects divided by the canvas zoom). Runs in the page; returns one entry per surface.
 */
function readInsets() {
  const page = document.querySelector('[data-testid=page]');
  const pr = page.getBoundingClientRect();
  const zoom = pr.width / (parseFloat(page.style.width) || pr.width);
  const rel = (r) => ({ left: (r.left - pr.left) / zoom, top: (r.top - pr.top) / zoom, right: (r.right - pr.left) / zoom, bottom: (r.bottom - pr.top) / zoom });
  const clipOf = (el) => {
    let r = { left: -1e9, top: -1e9, right: 1e9, bottom: 1e9 };
    for (let a = el.parentElement; a && a !== page; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (s.overflowX !== 'visible' || s.overflowY !== 'visible') {
        const c = rel(a.getBoundingClientRect());
        r = { left: Math.max(r.left, c.left), top: Math.max(r.top, c.top), right: Math.min(r.right, c.right), bottom: Math.min(r.bottom, c.bottom) };
      }
    }
    return r;
  };
  const cut = (r, c) => ({ left: Math.max(r.left, c.left), top: Math.max(r.top, c.top), right: Math.min(r.right, c.right), bottom: Math.min(r.bottom, c.bottom) });
  const contents = [];
  const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent.trim() || n.parentElement.closest('[data-theme-skip], .lp-top')) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    const clip = clipOf(n.parentElement);
    for (const r of range.getClientRects()) {
      const c = cut(rel(r), clip);
      if (c.right - c.left > 0.5 && c.bottom - c.top > 0.5) contents.push({ what: 'text', el: n.parentElement, ...c });
    }
  }
  for (const el of page.querySelectorAll('.lp-image, .lp-picture svg, .lc-icon, .lc-mark, .lc-social')) {
    if (el.closest('[data-theme-skip]')) continue;
    const box = el.closest('.lp-box');
    contents.push({ what: 'picture', el, bleed: !!box?.classList.contains('lp-bleed'), ...rel(el.getBoundingClientRect()) });
  }
  const inside = (c, s) => (c.left + c.right) / 2 > s.left && (c.left + c.right) / 2 < s.right && (c.top + c.bottom) / 2 > s.top && (c.top + c.bottom) / 2 < s.bottom;
  const out = [];
  const measure = (kind, id, s, list, sides) => {
    if (list.length === 0) return;
    const m = {
      left: Math.min(...list.map((c) => c.left - s.left)), right: Math.min(...list.map((c) => s.right - c.right)),
      top: Math.min(...list.map((c) => c.top - s.top)), bottom: Math.min(...list.map((c) => s.bottom - c.bottom)),
    };
    const pick = Object.fromEntries(sides.map((k) => [k, Math.round(m[k] * 10) / 10]));
    out.push({ kind, id, ...pick });
  };
  const surfaces = [
    ['card', '.lc-card'], ['banner', '.lc-banner'], ['button', '.lc-button'], ['field', '.lc-field'], ['choice', '.lc-choice'], ['step', '.lc-step'],
  ];
  for (const [kind, sel] of surfaces) {
    for (const el of page.querySelectorAll(sel)) {
      if (el.closest('[data-theme-skip]')) continue;
      const s = rel(el.getBoundingClientRect());
      const id = el.closest('.lp-box')?.dataset.block ?? '';
      const list = contents.filter((c) => c.el !== el.parentElement && inside(c, s) && !(kind === 'card' && c.el.closest('.lc-button')));
      measure(kind, id, s, list, ['left', 'right', 'top', 'bottom']);
    }
  }
  for (const el of page.querySelectorAll('[data-testid=band]')) {
    const s = rel(el.getBoundingClientRect());
    const boxes = [...page.querySelectorAll('.lp-box')].map((b) => ({ el: b, ...rel(b.getBoundingClientRect()) })).filter((b) => inside(b, s));
    const list = contents.filter((c) => inside(c, s)).concat(boxes.filter((b) => b.el.querySelector('.lc-card, .lp-image, .lp-picture')));
    measure('band', el.dataset.tone, s, list, ['top', 'bottom']);
  }
  const all = contents.filter((c) => !c.bleed);
  measure('page', '', { left: 0, top: 0, right: pr.width / zoom, bottom: pr.height / zoom }, all, ['left', 'right', 'top']);
  return out;
}

module.exports = { readInsets };
