/**
 * Measurements for builder-07-surfaces.cjs, read from the editor canvas in page pixels (the boxes' and marks'
 * inline styles, so the canvas zoom does not matter). Each check returns a list of problems; empty is a pass.
 */

/** Every drawn box with its marks, plus the page's bands and height; run in the page. */
function readPage() {
  const px = (el, k) => parseFloat(el.style[k]) || 0;
  const rect = (el) => ({ left: px(el, 'left'), top: px(el, 'top'), width: px(el, 'width'), height: px(el, 'height') });
  const page = document.querySelector('[data-testid=page]');
  const boxes = [...page.querySelectorAll('.lp-box')].map((el) => ({
    id: el.dataset.block, kind: el.dataset.kind ?? '', ...rect(el),
    marks: [...el.querySelectorAll('.lc')].map((m) => ({ cls: m.className, text: m.textContent, ...rect(m) })),
    radius: (() => { const c = el.querySelector('.lc-card'); return c ? parseFloat(getComputedStyle(c).borderTopLeftRadius) : 0; })(),
  }));
  const content = page.querySelector('.lp-content');
  const bands = [...page.querySelectorAll('[data-testid=band]')].map((el) => ({ tone: el.dataset.tone, top: px(el, 'top'), height: px(el, 'height') }));
  return { height: px(page, 'height'), contentTop: content ? px(content, 'top') : 0, boxes, bands };
}

const PAD = 24; // SPEC 2.5 "Surfaces": 1.5 em at 16 px.
const SLACK = 48; // Up to 2L of slack under a surface's content (a row of equal heights).
const near = (a, b) => Math.abs(a - b) <= 0.5;

/** Card and price panels: padding alike on all sides, list markers inside it, no accent bar on top, no empty icon. */
function surfaceProblems(data) {
  const out = [];
  for (const b of data.boxes.filter((x) => x.kind === 'card' || x.kind === 'price')) {
    const inner = b.marks.filter((m) => !m.cls.includes('lc-card'));
    if (inner.length === 0) continue;
    const left = Math.min(...inner.map((m) => m.left));
    const right = b.width - Math.max(...inner.map((m) => m.left + m.width));
    const top = Math.min(...inner.map((m) => m.top));
    const bottom = b.height - Math.max(...inner.map((m) => m.top + m.height));
    // In a centred row (SPEC 5.1) the panel fills the row and its content sits in the middle: top and bottom alike.
    const centred = top > PAD + 0.5 && Math.abs(top - bottom) <= 1;
    if (!near(left, PAD) || right < PAD - 0.5 || (!centred && !near(top, PAD))) out.push(`${b.id}: padding left ${left}, right ${right}, top ${top}, bottom ${bottom}`);
    if (!centred && (bottom < PAD - 0.5 || bottom > PAD + SLACK + 0.5)) out.push(`${b.id}: bottom padding ${bottom}`);
    for (const m of inner.filter((x) => x.cls.includes('lc-check'))) if (m.left < PAD) out.push(`${b.id}: marker at ${m.left}, outside the padding`);
    if (b.marks.some((m) => /\blc-rule\b/.test(m.cls))) out.push(`${b.id}: a separate accent bar is drawn`);
    if (b.radius <= 0) out.push(`${b.id}: the panel has no rounded border`);
    for (const m of inner.filter((x) => x.cls.includes('lc-icon'))) if (!/lc-icon-\w/.test(m.cls)) out.push(`${b.id}: an empty icon square`);
  }
  return out;
}

/** Sibling cards of one run share one width (to the pixel rounding of their edges). */
function widthProblems(data, groups) {
  const out = [];
  for (const ids of groups) {
    const widths = ids.map((id) => data.boxes.find((b) => b.id === id)?.width);
    if (widths.some((w) => w === undefined)) out.push(`${ids.join(', ')}: not all drawn`);
    // One span: the edges are rounded to whole pixels on their own, so widths may differ by 1 px.
    else if (Math.max(...widths) - Math.min(...widths) > 1) out.push(`${ids.join(', ')}: widths ${widths.join(', ')}`);
  }
  return out;
}

/** The footer: one surface (no inner panel), padding alike above and below, no band below, aligned, in columns. */
function footerProblems(data, columns) {
  const out = [];
  const f = data.boxes.find((b) => b.id === 'site-footer');
  if (!f) return ['no footer drawn'];
  if (f.marks.some((m) => /(^|\s)(lc-card|lc-footer)(\s|$)/.test(m.cls) && m.width >= f.width - 1)) out.push('an inner footer panel is drawn');
  const top = Math.min(...f.marks.map((m) => m.top));
  const bottom = f.height - Math.max(...f.marks.map((m) => m.top + m.height));
  if (!near(top, bottom)) out.push(`padding above ${top}, below ${bottom}`);
  if (!near(data.contentTop + f.top + f.height, data.height)) out.push(`${data.height - data.contentTop - f.top - f.height} px of page below the footer`);
  const band = data.bands.find((b) => near(b.top, data.contentTop + f.top));
  if (band && !near(band.top + band.height, data.height)) out.push(`the footer band ends at ${band.top + band.height} of ${data.height}`);
  const lefts = data.boxes.filter((b) => b.id !== 'site-footer').map((b) => b.left);
  if (!near(f.left, Math.min(...lefts))) out.push(`footer left ${f.left}, content left ${Math.min(...lefts)}`);
  const heads = f.marks.filter((m) => m.cls.includes('lc-footer-head'));
  const brand = f.marks.find((m) => m.cls.includes('lc-footer-brand'));
  if (!brand || heads.length !== 2) out.push(`brand ${brand ? 'drawn' : 'missing'}, ${heads.length} column titles`);
  else if (columns && !(near(heads[0].top, brand.top) && near(heads[1].top, brand.top) && brand.left < heads[0].left && heads[0].left < heads[1].left)) out.push('columns not side by side');
  // The brand column starts at the brand mark when there is one (R45: the name sits beside it).
  else if (!columns && !(near(heads[0].left, Math.min(brand.left, ...f.marks.filter((m) => m.cls.includes('lc-mark')).map((m) => m.left))) && brand.top < heads[0].top && heads[0].top < heads[1].top)) out.push('columns not stacked');
  if (!f.marks.some((m) => m.cls.includes('lc-footer-note') && m.text.startsWith('\u00A9'))) out.push('no © bottom line');
  const links = f.marks.filter((m) => m.cls.includes('lc-footer-link')).map((m) => m.text);
  for (const help of ['FAQ', 'Contact us']) if (!links.some((t) => t.includes(help))) out.push(`no "${help}" link in ${links.join(', ')}`);
  return out;
}

module.exports = { readPage, surfaceProblems, widthProblems, footerProblems };
