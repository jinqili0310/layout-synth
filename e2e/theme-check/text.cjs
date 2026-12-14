/**
 * In-page half of the theme check: text contrast (rule 5 of themes.md "Enforcement"). Runs inside the browser;
 * see walk.cjs for what these functions may use.
 */

/** Whether an element shows text of its own: a non-blank text node child, or a text field's value/placeholder. */
function tcHasText(el) {
  for (const node of el.childNodes) if (node.nodeType === 3 && /\S/.test(node.nodeValue || '')) return true;
  const plain = ['hidden', 'checkbox', 'radio', 'range', 'color', 'file', 'image'];
  if (el.localName === 'textarea' || (el.localName === 'input' && !plain.includes(el.type))) {
    return Boolean(el.value || el.getAttribute('placeholder'));
  }
  return false;
}

/** Whether text is drawn at all: a box with area, visibility visible and no opacity on the way up. */
function tcVisible(el, cs) {
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0 || cs.visibility !== 'visible') return false;
  for (let n = el; n; n = n.parentElement) if (parseFloat(getComputedStyle(n).opacity) !== 1) return false;
  return true;
}

/** The first opaque background-color from el up to (excluding) stop, as { hex, from }, or null. */
function tcOpaqueUp(el, stop) {
  for (let n = el; n && n !== stop; n = n.parentElement) {
    const c = tcParseColour(getComputedStyle(n).backgroundColor);
    if (c && c.alpha === 1) return { hex: c.hex, from: tcSel(n) };
  }
  return null;
}

/** The element's box cut down to its clipping ancestors (overflow other than visible) below the root. */
function tcClipped(el, root) {
  const r = el.getBoundingClientRect();
  const box = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  for (let n = el.parentElement; n && n !== root; n = n.parentElement) {
    if (getComputedStyle(n).overflow === 'visible') continue;
    const c = n.getBoundingClientRect();
    box.left = Math.max(box.left, c.left);
    box.top = Math.max(box.top, c.top);
    box.right = Math.min(box.right, c.right);
    box.bottom = Math.min(box.bottom, c.bottom);
  }
  return box;
}

/** The last opaque shape (in paint order) whose box holds the point, or null. */
function tcPlateAt(ctx, cx, cy) {
  let found = null;
  for (const p of ctx.plates || []) {
    const pr = p.getBoundingClientRect();
    if (pr.left <= cx && cx <= pr.right && pr.top <= cy && cy <= pr.bottom) found = p;
  }
  if (!found) return null;
  return { hex: tcParseColour(getComputedStyle(found).backgroundColor).hex, from: tcSel(found) };
}

/**
 * The colour behind an element: the first opaque background below the page root; then an opaque shape drawn
 * under the element's centre (such as a banner plate); then a section band whose box holds the centre (the last
 * such band, as it is drawn on top); then the root and what is behind it.
 */
function tcBackdrop(ctx, el) {
  const own = tcOpaqueUp(el, ctx.root);
  if (own) return own;
  const r = el.getBoundingClientRect();
  const cy = r.top + r.height / 2;
  const seen = tcClipped(el, ctx.root);
  const plate = tcPlateAt(ctx, (seen.left + seen.right) / 2, (seen.top + seen.bottom) / 2);
  if (plate) return plate;
  let band = null;
  for (const b of ctx.bands) {
    const br = b.getBoundingClientRect();
    if (br.height > 0 && br.top <= cy && cy <= br.bottom) band = b;
  }
  if (band) {
    const c = tcParseColour(getComputedStyle(band).backgroundColor);
    if (c && c.alpha === 1) return { hex: c.hex, from: tcSel(band) };
  }
  return tcOpaqueUp(ctx.root, null) || { hex: '#ffffff', from: 'canvas' };
}

/** The colour text is drawn in: fill for SVG text, the placeholder colour for an empty field. */
function tcTextColour(el, cs) {
  if (el instanceof SVGElement) return cs.fill;
  const field = el.localName === 'input' || el.localName === 'textarea';
  if (field && !el.value) return getComputedStyle(el, '::placeholder').color;
  return cs.color;
}

/** Rule 5: 4.5:1 for text, 3:1 from 24 px (computed CSS px, transforms ignored). */
function tcText(ctx, el, cs) {
  if (!tcVisible(el, cs)) return;
  const fg = tcParseColour(tcTextColour(el, cs));
  if (!fg) return;
  ctx.counts.texts += 1;
  const bg = tcBackdrop(ctx, el);
  const size = parseFloat(cs.fontSize) || 0;
  const min = size >= 24 ? 3 : 4.5;
  const ratio = tcContrast(fg.hex, bg.hex);
  if (ratio >= min) return;
  const words = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(' ');
  const text = (words.trim() || el.value || el.getAttribute('placeholder') || '').replace(/\s+/g, ' ').slice(0, 40);
  const detail = `"${text}" ${fg.hex} on ${bg.hex} (from ${bg.from}) is ${ratio.toFixed(2)}:1 < ${min} at ${size}px`;
  tcReport(ctx, 'contrast', el, detail);
}

module.exports = { tcHasText, tcVisible, tcOpaqueUp, tcClipped, tcPlateAt, tcBackdrop, tcTextColour, tcText };
