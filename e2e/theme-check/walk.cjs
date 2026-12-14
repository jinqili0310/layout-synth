/**
 * In-page half of the theme check: the walk and the paint rules (1 and 2 of themes.md "Enforcement").
 * These functions run inside the browser: check.cjs sends their source with page.evaluate, so each one may use
 * only its arguments, browser globals and the other tc* functions (colour.cjs, picture.cjs, text.cjs, this file).
 */

/** Entry point. payload: { packs: { [id]: { pack: hex[], tones: {...} } }, root: selector | null, max }. */
function tcRun(payload) {
  const out = { violations: [], total: 0, max: payload.max };
  const counts = { elements: 0, texts: 0, pictures: 0, fills: 0 };
  const roots = tcRoots(payload.root);
  if (roots.length === 0) {
    tcReport({ out }, 'no-page', document.documentElement, `no .lp-page under ${payload.root || 'the document'}`);
  }
  for (const root of roots) {
    const id = root.getAttribute('data-theme');
    const theme = id && Object.prototype.hasOwnProperty.call(payload.packs, id) ? payload.packs[id] : null;
    const ctx = { out, counts, root, id, theme: theme && tcThemeSets(theme) };
    if (!ctx.theme) {
      tcReport(ctx, 'no-pack', root, `data-theme "${id}" is not a pack of themes.json`);
      continue;
    }
    ctx.bands = Array.from(root.querySelectorAll('.lp-band')).filter((b) => !tcSkipped(b, root));
    ctx.plates = tcPlates(root, ctx.bands);
    tcWalk(ctx);
  }
  return { ok: out.total === 0, violations: out.violations, counts: { ...counts, violations: out.total } };
}

/** Opaque shapes inside the root that are not section bands: what text drawn over them, not inside them, sits on. */
function tcPlates(root, bands) {
  return Array.from(root.querySelectorAll('*')).filter((el) => {
    if (bands.includes(el) || tcSkipped(el, root)) return false;
    const c = tcParseColour(getComputedStyle(el).backgroundColor);
    return Boolean(c && c.alpha === 1);
  });
}

/** The JSON pack data with its colour lists as Sets. */
function tcThemeSets(theme) {
  const tones = {};
  for (const [tone, t] of Object.entries(theme.tones)) {
    tones[tone] = { bg: t.bg, sky: t.sky, colours: new Set(t.colours), picture: new Set(t.picture) };
  }
  return { pack: new Set(theme.pack), tones };
}

/** Every .lp-page in (or equal to) the elements the selector matches; the whole document without one. */
function tcRoots(selector) {
  const scopes = selector ? Array.from(document.querySelectorAll(selector)) : [document.documentElement];
  const found = new Set();
  for (const scope of scopes) {
    if (scope.matches('.lp-page')) found.add(scope);
    scope.querySelectorAll('.lp-page').forEach((p) => found.add(p));
  }
  return Array.from(found);
}

/** Whether a subtree is left out: editor overlays, the fold line, nested pages and SVG parts that never paint. */
function tcPrune(el) {
  if (el.hasAttribute('data-theme-skip') || el.matches('.lp-fold, .lp-page')) return true;
  const unpainted = ['defs', 'clipPath', 'mask', 'pattern', 'marker', 'symbol', 'linearGradient', 'radialGradient',
    'filter', 'title', 'desc', 'metadata', 'style', 'script', 'template', 'head'];
  return unpainted.includes(el.localName);
}

/** Whether an element is in a pruned subtree below root. */
function tcSkipped(el, root) {
  for (let n = el; n && n !== root; n = n.parentElement) if (tcPrune(n)) return true;
  return false;
}

function tcWalk(ctx) {
  const stack = [ctx.root];
  while (stack.length > 0) {
    const el = stack.pop();
    if (el !== ctx.root && tcPrune(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none') continue;
    tcElement(ctx, el, cs);
    for (let i = el.children.length - 1; i >= 0; i -= 1) stack.push(el.children[i]);
  }
}

function tcElement(ctx, el, cs) {
  ctx.counts.elements += 1;
  if (cs.visibility === 'visible') {
    tcBoxColours(ctx, el, cs, '');
    tcPaint(ctx, el, cs, '');
    tcPseudos(ctx, el);
    if (el instanceof SVGElement) tcSvgPaint(ctx, el, cs);
  }
  if (el.matches('svg.lp-pic')) tcPicture(ctx, el);
  if (el.localName === 'img') tcImg(ctx, el);
  if (tcHasText(el)) tcText(ctx, el, cs);
}

function tcReport(ctx, kind, el, detail) {
  ctx.out.total += 1;
  if (ctx.out.violations.length < ctx.out.max) ctx.out.violations.push({ kind, selector: tcSel(el), detail });
}

/** tag#id.class.class[data-testid][data-tone], enough to find the element again. */
function tcSel(el) {
  let s = el.localName;
  if (el.id) s += `#${el.id}`;
  const cls = typeof el.className === 'string' ? el.className : el.getAttribute('class') || '';
  s += cls.split(/\s+/).filter(Boolean).slice(0, 3).map((c) => `.${c}`).join('');
  for (const a of ['data-testid', 'data-tone', 'data-theme']) if (el.hasAttribute(a)) s += `[${a}=${el.getAttribute(a)}]`;
  return s;
}

/** Rule 1: transparent, or exactly (alpha 1) a role colour of the pack. */
function tcColour(ctx, el, what, value) {
  const c = tcParseColour(value);
  if (c && c.alpha === 0) return;
  if (c && c.alpha === 1 && ctx.theme.pack.has(c.hex)) return;
  const why = !c ? 'not an sRGB colour' : c.alpha !== 1 ? `partly transparent (alpha ${c.alpha})` : 'not in the pack';
  tcReport(ctx, 'off-pack', el, `${what} ${value} is ${why} (pack ${ctx.id})`);
}

function tcBoxColours(ctx, el, cs, pseudo) {
  tcColour(ctx, el, `${pseudo}color`, cs.color);
  tcColour(ctx, el, `${pseudo}background-color`, cs.backgroundColor);
  for (const side of ['top', 'right', 'bottom', 'left']) {
    const width = parseFloat(cs.getPropertyValue(`border-${side}-width`)) || 0;
    const style = cs.getPropertyValue(`border-${side}-style`);
    if (width > 0 && style !== 'none' && style !== 'hidden') {
      tcColour(ctx, el, `${pseudo}border-${side}-color`, cs.getPropertyValue(`border-${side}-color`));
    }
  }
  if (cs.outlineStyle !== 'none' && (parseFloat(cs.outlineWidth) || 0) > 0) {
    tcColour(ctx, el, `${pseudo}outline-color`, cs.outlineColor);
  }
  if (cs.textDecorationLine && cs.textDecorationLine !== 'none') {
    tcColour(ctx, el, `${pseudo}text-decoration-color`, cs.textDecorationColor);
  }
  const textFill = cs.getPropertyValue('-webkit-text-fill-color');
  if (textFill) tcColour(ctx, el, `${pseudo}-webkit-text-fill-color`, textFill);
  if ((parseFloat(cs.getPropertyValue('-webkit-text-stroke-width')) || 0) > 0) {
    tcColour(ctx, el, `${pseudo}-webkit-text-stroke-color`, cs.getPropertyValue('-webkit-text-stroke-color'));
  }
}

/** Rule 2: nothing that paints colours other than the flat ones above. */
function tcPaint(ctx, el, cs, pseudo) {
  for (const prop of ['background-image', 'box-shadow', 'text-shadow', 'filter', 'backdrop-filter']) {
    const v = cs.getPropertyValue(prop).trim();
    if (v && v !== 'none') tcReport(ctx, 'paint', el, `${pseudo}${prop} is ${v.slice(0, 120)}`);
  }
}

/** ::before/::after boxes that are drawn, list markers and input placeholders. */
function tcPseudos(ctx, el) {
  for (const p of ['::before', '::after']) {
    const cs = getComputedStyle(el, p);
    if (cs.content === 'none' || cs.content === 'normal' || cs.display === 'none') continue;
    tcBoxColours(ctx, el, cs, `${p} `);
    tcPaint(ctx, el, cs, `${p} `);
  }
  if (getComputedStyle(el).display === 'list-item') tcColour(ctx, el, '::marker color', getComputedStyle(el, '::marker').color);
  if ((el.localName === 'input' || el.localName === 'textarea') && el.getAttribute('placeholder')) {
    tcColour(ctx, el, '::placeholder color', getComputedStyle(el, '::placeholder').color);
  }
}

/** Rule 1 for SVG shapes: computed fill and stroke; url() paint servers and partial opacity are refused. */
function tcSvgPaint(ctx, el, cs) {
  const painted = ['rect', 'circle', 'ellipse', 'path', 'polygon', 'polyline', 'line', 'text', 'tspan', 'textPath', 'use'];
  if (!painted.includes(el.localName)) return;
  for (const prop of ['fill', 'stroke']) {
    if (prop === 'fill' && el.localName === 'line') continue;
    const v = cs.getPropertyValue(prop).trim();
    if (v === 'none') continue;
    ctx.counts.fills += 1;
    if (v.startsWith('url(')) tcReport(ctx, 'paint', el, `${prop} is a paint server ${v}`);
    else tcColour(ctx, el, prop, v);
  }
  for (const prop of ['opacity', 'fill-opacity', 'stroke-opacity']) {
    const v = parseFloat(cs.getPropertyValue(prop));
    if (!Number.isNaN(v) && v !== 1) tcReport(ctx, 'off-pack', el, `${prop} ${v} blends colours (pack ${ctx.id})`);
  }
}

module.exports = {
  tcPlates,
  tcRun, tcThemeSets, tcRoots, tcPrune, tcSkipped, tcWalk, tcElement, tcReport, tcSel, tcColour, tcBoxColours,
  tcPaint, tcPseudos, tcSvgPaint,
};
