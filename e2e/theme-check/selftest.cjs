/**
 * Self-test of the independent theme check (e2e/theme-check/check.cjs) on small synthetic pages that follow its
 * DOM contract. Clean pages under two packs must pass; each red case must fail with its own kind.
 *
 *   node e2e/theme-check/selftest.cjs
 */
const { chromium } = require('playwright');
const { loadThemes, packColours, pictureColours, contrast, checkPage } = require('./check.cjs');

const themes = loadThemes();
const rolesOf = (packId) => {
  const pack = themes.packs.find((p) => p.id === packId);
  if (!pack) throw new Error(`no pack ${packId}`);
  return pack.roles;
};

/** A picture following the contract; `fills` overrides sky/sun/far/near. */
function pic(packId, tone, fills = {}) {
  const roles = rolesOf(packId);
  const scheme = themes.schemes[tone];
  const f = { sky: roles[scheme.sky], far: roles[scheme.far], near: roles[scheme.near], sun: roles[scheme.sun], ...fills };
  if (!pictureColours(themes, packId, tone).colours.has(f.sky.toLowerCase()) && !fills.sky) throw new Error('sky outside palette');
  return `<svg class="lp-pic" data-tone="${tone}" data-scene="sun" data-seed="7" viewBox="0 0 300 200" width="300"
    height="200" preserveAspectRatio="xMidYMid slice"><rect width="300" height="200" fill="${f.sky}"/>
    <circle cx="220" cy="60" r="30" fill="${f.sun}"/><path d="M0 150 L150 100 L300 150 V200 H0Z" fill="${f.far}"/>
    <polygon points="0,200 100,160 200,200" fill="${f.near}"/></svg>`;
}

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

/** A clean page in a pack: text in every role that carries it, an accent band and section, two pictures. */
function pageHtml(packId, extra = '') {
  const r = rolesOf(packId);
  return `<!doctype html><html><head><style>
    body { margin: 0; }
    .lp-page { position: relative; width: 800px; height: 900px; background: ${r.background}; color: ${r.ink};
      font: 16px/1.4 sans-serif; }
    .lp-band { position: absolute; left: 0; right: 0; pointer-events: none; z-index: 0; }
    .lp-box, .lp-hit { position: absolute; z-index: 1; left: 20px; width: 520px; }
    h1 { font-size: 32px; margin: 0; color: ${r.title}; }
    p { margin: 0 0 6px; }
  </style></head><body>
  <div id="page" class="lp-page" data-theme="${packId}">
    <div class="lp-band" data-tone="accent" style="top: 400px; height: 300px; background: ${r.accent}"></div>
    <div class="lp-box" style="top: 10px"><h1>A heading</h1><p>Body text <span style="color: ${r.muted}">muted
      </span><b style="color: ${r.accent}">12</b></p>
      <div style="background: ${r.surface}; border: 1px solid ${r.field}; padding: 4px">In a card</div></div>
    <div class="lp-box" style="top: 160px">${pic(packId, 'background')}</div>
    <div class="lp-hit" data-tone="accent" style="top: 420px"><p style="color: ${r.onAccent}">On the accent</p>
      ${pic(packId, 'accent')}</div>
    <div class="lp-fold" style="position: absolute; top: 380px; width: 100%; border-top: 2px dashed #ff00ff"></div>
    <div data-theme-skip style="position: absolute; top: 0; background: #123456; color: #ff0000">overlay</div>
    <img src="${PNG}" width="10" height="10" style="position: absolute; top: 720px">
    ${extra}
  </div></body></html>`;
}

/** A red case: an extra element at the foot of the classic page. */
const below = (html, style = '') => `<div class="lp-box" style="top: 760px; ${style}">${html}</div>`;

/** A banner: an opaque plate with a clipped run of text drawn over it as a sibling, not a child. */
const plate = (bg, fg) => `<div class="lp-box" style="top: 760px; height: 40px"><div style="position: absolute;
  inset: 0; background: ${bg}"></div><div style="position: absolute; inset: 10px 0; overflow: hidden; color: ${fg};
  white-space: nowrap"><span style="display: inline-block">${'A long moving banner run · '.repeat(8)}</span></div></div>`;

/** A clean classic page followed by a second page whose pack is nightshade but which keeps classic colours. */
function twoPages() {
  const second = pageHtml('classic').replace('id="page" class="lp-page" data-theme="classic"', 'id="second" class="lp-page" data-theme="nightshade"');
  return pageHtml('classic').replace('</body>', `${second.slice(second.indexOf('<div id="second"'), second.indexOf('</body>'))}</body>`);
}

function cases() {
  const r = rolesOf('classic');
  return [
    { name: 'clean page passes under classic', pack: 'classic' },
    { name: 'clean page passes under nightshade (dark)', pack: 'nightshade' },
    { name: 'an off-pack background fails', extra: below('<div style="background: #123456">x</div>'), kind: 'off-pack' },
    { name: 'a low-contrast text pair of pack colours fails', extra: below(`<p style="color: ${r.line}">faint</p>`), kind: 'contrast' },
    { name: 'the band behind text counts for contrast', extra: `<p class="lp-box" style="top: 600px">ink on accent</p>`, kind: 'contrast' },
    { name: 'a pack colour outside the picture palette fails', extra: below(pic('classic', 'background', { near: r.ink })), kind: 'picture-fill' },
    { name: 'a foreign picture fill fails', extra: below(pic('classic', 'background', { far: '#abcdef' })), kind: 'picture-fill' },
    { name: 'a sky too close to its section fails', extra: below(pic('classic', 'background', { sky: r.surface })), kind: 'picture-edge' },
    { name: 'a picture of another section colour fails', extra: `<div class="lp-hit" data-tone="accent" style="top: 600px">${pic('classic', 'background')}</div>`, kind: 'picture-tone' },
    { name: 'a semi-transparent colour fails', extra: below('<div style="background: rgba(0,0,0,0.5)">x</div>'), kind: 'off-pack' },
    { name: 'a document without .lp-page fails', html: '<p>no page</p>', kind: 'no-page' },
    { name: 'every .lp-page is checked; opts.root restricts', html: twoPages(), kind: 'off-pack', only: '#second' },
    { name: 'text over a sibling plate is read against the plate', extra: plate(r.title, r.surface) },
    { name: 'low-contrast text over a sibling plate fails', extra: plate(r.title, r.title), kind: 'contrast' },
    { name: 'a gradient background fails', extra: below('x', `background-image: linear-gradient(${r.accent}, ${r.background})`), kind: 'paint' },
  ];
}

function unitChecks() {
  const failures = [];
  if (Math.abs(contrast('#000000', '#ffffff') - 21) > 1e-9) failures.push('contrast(black, white) is not 21');
  if (contrast('#777777', '#777777') !== 1) failures.push('contrast of a colour with itself is not 1');
  if (!packColours(themes, 'classic').has(rolesOf('classic').accent.toLowerCase())) failures.push('classic accent missing');
  return failures;
}

/** Runs one case: { ok, detail }. */
async function runCase(page, c) {
  await page.setContent(c.html || pageHtml(c.pack || 'classic', c.extra || ''));
  const res = await checkPage(page, themes);
  if (c.only) {
    const clean = await checkPage(page, themes, { root: '#page' });
    const restricted = await checkPage(page, themes, { root: c.only });
    if (!clean.ok || restricted.ok) return { ok: false, detail: `opts.root: #page ok=${clean.ok}, ${c.only} ok=${restricted.ok}` };
  }
  const kinds = [...new Set(res.violations.map((v) => v.kind))];
  if (!c.kind) {
    if (!res.ok) return { ok: false, detail: `${res.counts.violations} violation(s): ${JSON.stringify(res.violations.slice(0, 3))}` };
    if (res.counts.texts < 4 || res.counts.pictures !== 2) return { ok: false, detail: `walked too little: ${JSON.stringify(res.counts)}` };
    return { ok: true, detail: `0 violations, ${JSON.stringify(res.counts)}` };
  }
  if (res.ok || !kinds.includes(c.kind)) return { ok: false, detail: `expected ${c.kind}, got ${kinds.join(', ') || 'none'}` };
  const first = res.violations.find((v) => v.kind === c.kind);
  return { ok: true, detail: `${c.kind} (${kinds.join(', ')}): ${first ? `${first.selector} ${first.detail}` : ''}` };
}

async function main() {
  let passed = 0;
  let failed = 0;
  const unit = unitChecks();
  console.log(`  ${unit.length === 0 ? '✓' : '✗'} colour maths${unit.length ? ` — ${unit.join('; ')}` : ''}`);
  if (unit.length === 0) passed += 1; else failed += 1;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 1000 } });
  for (const c of cases()) {
    const { ok, detail } = await runCase(page, c).catch((e) => ({ ok: false, detail: `threw ${e.message}` }));
    console.log(`  ${ok ? '✓' : '✗'} ${c.name} — ${detail}`);
    if (ok) passed += 1; else failed += 1;
  }
  await browser.close();
  console.log(`${passed} passed, ${failed} failed`);
  process.exitCode = failed > 0 ? 1 : 0;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
