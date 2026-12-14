/**
 * In-page half of the theme check: placeholder pictures (rules 3 and 4 of themes.md "Enforcement") and SVG data
 * images. Runs inside the browser; see walk.cjs for what these functions may use.
 */

/** The section colour of an element: its nearest ancestor-or-self [data-tone] up to the page root. */
function tcTone(el, root) {
  for (let n = el; n; n = n.parentElement) {
    if (n.hasAttribute('data-tone')) return n.getAttribute('data-tone');
    if (n === root) break;
  }
  return 'background';
}

/** Rules 3 and 4 for one svg.lp-pic. */
function tcPicture(ctx, svg) {
  ctx.counts.pictures += 1;
  const tone = svg.getAttribute('data-tone');
  const scheme = tone && Object.prototype.hasOwnProperty.call(ctx.theme.tones, tone) ? ctx.theme.tones[tone] : null;
  if (!scheme) {
    tcReport(ctx, 'picture-fill', svg, `data-tone "${tone}" is not a section colour`);
    return;
  }
  const section = svg.parentElement ? tcTone(svg.parentElement, ctx.root) : 'background';
  if (section !== tone) tcReport(ctx, 'picture-tone', svg, `picture drawn for "${tone}" in a "${section}" section`);
  const painted = ['rect', 'circle', 'ellipse', 'path', 'polygon', 'polyline', 'line', 'text', 'tspan', 'use'];
  for (const node of svg.querySelectorAll('*')) {
    if (tcSkipped(node, svg)) continue;
    const shape = painted.includes(node.localName);
    for (const prop of ['fill', 'stroke']) {
      // A shape paints its computed value (its attribute included); a group's attribute is only inherited.
      const attr = node.getAttribute(prop);
      if (!shape && attr !== null && attr.trim() !== 'none') tcPicColour(ctx, scheme, tone, node, `${prop} attribute`, attr);
      if (!shape || (prop === 'fill' && node.localName === 'line')) continue;
      const v = getComputedStyle(node).getPropertyValue(prop).trim();
      if (v !== 'none') tcPicColour(ctx, scheme, tone, node, prop, v);
    }
  }
  tcSky(ctx, svg, scheme, tone);
}

/** Rule 3: a picture colour must be one of the picture slots of its own section colour. */
function tcPicColour(ctx, scheme, tone, el, what, value) {
  ctx.counts.fills += 1;
  const c = tcParseColour(value);
  if (c && c.alpha === 1 && scheme.picture.has(c.hex)) return;
  const allowed = Array.from(scheme.picture).join(' ');
  tcReport(ctx, 'picture-fill', el, `${what} ${value} is not a picture colour of "${tone}" in ${ctx.id} (${allowed})`);
}

/** Rule 4: the first painted shape is the sky; it covers the picture and keeps 3:1 against the section. */
function tcSky(ctx, svg, scheme, tone) {
  const shapes = Array.from(svg.querySelectorAll('rect, circle, ellipse, path, polygon, polyline'));
  const sky = shapes.find((s) => !tcSkipped(s, svg) && getComputedStyle(s).fill !== 'none');
  if (!sky) {
    tcReport(ctx, 'picture-edge', svg, 'the picture has no painted shape (no sky)');
    return;
  }
  const c = tcParseColour(getComputedStyle(sky).fill);
  if (!c || c.alpha !== 1) {
    tcReport(ctx, 'picture-edge', sky, `sky fill ${getComputedStyle(sky).fill} is not an opaque colour`);
    return;
  }
  const ratio = tcContrast(c.hex, scheme.bg);
  if (ratio < 3) {
    tcReport(ctx, 'picture-edge', sky, `sky ${c.hex} on "${tone}" section ${scheme.bg} is ${ratio.toFixed(2)}:1 < 3`);
  }
  const a = svg.getBoundingClientRect();
  const b = sky.getBoundingClientRect();
  const covers = b.left <= a.left + 1 && b.top <= a.top + 1 && b.right >= a.right - 1 && b.bottom >= a.bottom - 1;
  if (sky.localName !== 'rect' || !covers) {
    tcReport(ctx, 'picture-edge', sky, `the first shape (<${sky.localName}>) is not a rect covering the picture`);
  }
}

/** The markup of a data:image/svg URL, or null for any other source. */
function tcSvgSource(src) {
  if (!/^data:image\/svg/i.test(src)) return null;
  const comma = src.indexOf(',');
  if (comma < 0) return '';
  const body = src.slice(comma + 1);
  try {
    return /;base64/i.test(src.slice(0, comma)) ? atob(body) : decodeURIComponent(body);
  } catch (e) {
    return '';
  }
}

/**
 * An <img> showing SVG data: its declared colours must be pack colours, without gradients or filters. Raster
 * images are user content and are not looked into (their element's own box is checked by the walk).
 */
function tcImg(ctx, img) {
  const markup = tcSvgSource(img.getAttribute('src') || '');
  if (markup === null) return;
  const doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
  for (const tag of ['linearGradient', 'radialGradient', 'pattern', 'filter']) {
    if (doc.getElementsByTagName(tag).length > 0) tcReport(ctx, 'paint', img, `SVG image uses <${tag}>`);
  }
  for (const node of doc.querySelectorAll('*')) {
    for (const prop of ['fill', 'stroke', 'stop-color', 'color', 'flood-color']) {
      const v = (node.getAttribute(prop) || '').trim();
      if (!v || v === 'none' || /^currentcolor$/i.test(v)) continue;
      ctx.counts.fills += 1;
      if (v.startsWith('url(')) tcReport(ctx, 'paint', img, `SVG image ${prop} is a paint server ${v}`);
      else tcColour(ctx, img, `SVG image ${prop}`, v);
    }
  }
  const styled = markup.match(/(?:fill|stroke|stop-color|color)\s*:\s*[^;"'}]+/gi) || [];
  for (const decl of styled) {
    const v = decl.slice(decl.indexOf(':') + 1).trim();
    if (v === 'none' || /^currentcolor$/i.test(v)) continue;
    ctx.counts.fills += 1;
    tcColour(ctx, img, 'SVG image style', v);
  }
}

module.exports = { tcTone, tcPicture, tcPicColour, tcSky, tcSvgSource, tcImg };
