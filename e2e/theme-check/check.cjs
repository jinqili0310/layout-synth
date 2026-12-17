/**
 * Independent colour and contrast check for rendered pages (docs/editor/themes.md, "Enforcement").
 *
 * Independent: it requires nothing from apps/ or packages/ and shares no code with the editor. It reads the
 * colour data itself from docs/editor/themes.json and checks a page through this DOM contract only:
 *   - a page root `.lp-page[data-theme=<pack id>]` (the export's `#page`); every one in the document is checked;
 *   - section backgrounds `.lp-band[data-tone=soft|accent|inverse]` behind the content, spanning the page;
 *   - an element's section colour is its nearest ancestor-or-self `[data-tone]`, else `background`;
 *   - pictures `svg.lp-pic[data-tone][data-scene][data-seed]` whose first painted shape is a full-size sky rect;
 *   - `[data-theme-skip]` subtrees and `.lp-fold` are skipped; raster <img> pixels are user content.
 * Violation kinds: off-pack, paint, picture-fill, picture-tone, picture-edge, contrast (and no-page, no-pack).
 * A root whose id is a "Your colour" pack (`custom-<hex>-<base>-<fonts>`) is checked against the pack recovered from
 * the page's own CSS (custom.cjs), which must itself pass every rule (custom-pack, custom-contrast).
 *
 *   const { loadThemes, checkPage } = require('./theme-check/check.cjs');
 *   const result = await checkPage(page, loadThemes());   // { ok, violations, counts }
 *
 * The rules run inside the browser: the tc* functions of colour.cjs, walk.cjs, picture.cjs and text.cjs are sent
 * as source with page.evaluate, so they only use browser globals and each other.
 */
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const colour = require('./colour.cjs');
const walk = require('./walk.cjs');
const picture = require('./picture.cjs');
const text = require('./text.cjs');
const { withCustomPacks } = require('./custom.cjs');

const ROOT = join(__dirname, '..', '..');
const DEFAULT_THEMES = join(ROOT, 'docs', 'editor', 'themes.json');
const TONES = ['background', 'soft', 'accent', 'inverse'];
const PICTURE_SLOTS = ['sky', 'far', 'near', 'sun'];

/** The parsed themes.json (docs/editor/themes.json by default). */
function loadThemes(path = DEFAULT_THEMES) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function packOf(themes, packId) {
  const pack = themes.packs.find((p) => p.id === packId);
  if (!pack) throw new Error(`no pack "${packId}" in themes.json`);
  return pack;
}

function schemeOf(themes, tone) {
  const scheme = themes.schemes[tone];
  if (!scheme) throw new Error(`no scheme for section colour "${tone}" in themes.json`);
  return scheme;
}

/** The hex a slot of a section colour's scheme takes in a pack. */
function slotHex(themes, packId, tone, slot) {
  const role = schemeOf(themes, tone)[slot];
  const hex = colour.tcNormHex(packOf(themes, packId).roles[role] || '');
  if (!hex) throw new Error(`slot ${slot} of "${tone}" names role "${role}", which has no hex in ${packId}`);
  return hex;
}

/** Every role colour of a pack, as lowercase '#rrggbb'. */
function packColours(themes, packId) {
  const roles = packOf(themes, packId).roles;
  return new Set(Object.keys(roles).map((role) => {
    const hex = colour.tcNormHex(roles[role]);
    if (!hex) throw new Error(`role ${role} of ${packId} is not a hex colour: ${roles[role]}`);
    return hex;
  }));
}

/** The colours a section colour's scheme maps its slots to (all slots). */
function sectionColours(themes, packId, tone) {
  return new Set(Object.keys(schemeOf(themes, tone)).map((slot) => slotHex(themes, packId, tone, slot)));
}

/** A section colour's picture palette (sky, far, near, sun), its sky and the section's bg. */
function pictureColours(themes, packId, tone) {
  const colours = new Set(PICTURE_SLOTS.map((slot) => slotHex(themes, packId, tone, slot)));
  return { colours, sky: slotHex(themes, packId, tone, 'sky'), bg: slotHex(themes, packId, tone, 'bg') };
}

/** WCAG 2.x contrast ratio of two hex colours. */
function contrast(hexA, hexB) {
  return colour.tcContrast(hexA, hexB);
}

/** The JSON the in-page walk gets: per pack, its colours and per section colour its slots. */
function payloadOf(themes) {
  const packs = {};
  for (const { id } of themes.packs) {
    const tones = {};
    for (const tone of TONES) {
      const pic = pictureColours(themes, id, tone);
      tones[tone] = {
        bg: pic.bg, sky: pic.sky, colours: [...sectionColours(themes, id, tone)], picture: [...pic.colours],
      };
    }
    packs[id] = { pack: [...packColours(themes, id)], tones };
  }
  return packs;
}

/** The source of the in-page check: every tc* function, then a call of tcRun with the payload. */
function inPageSource(payload) {
  const fns = [colour, walk, picture, text].flatMap((m) => Object.values(m)).map((fn) => fn.toString());
  return `(() => {\n${fns.join('\n')}\nreturn tcRun(${JSON.stringify(payload)});\n})()`;
}

/**
 * Checks every `.lp-page` of a Playwright page (or those in/at opts.root, a selector). opts.max caps the listed
 * violations (default 50); counts.violations counts them all.
 */
async function checkPage(page, themes, opts = {}) {
  const extra = await withCustomPacks(page, themes);
  const max = opts.max === undefined ? 50 : opts.max;
  const payload = { packs: payloadOf(extra.themes), root: opts.root || null, max };
  const result = await page.evaluate(inPageSource(payload));
  if (extra.violations.length === 0) return { ...result, custom: extra.custom };
  const violations = [...extra.violations, ...result.violations].slice(0, max);
  const total = result.counts.violations + extra.violations.length;
  return { ok: false, violations, counts: { ...result.counts, violations: total }, custom: extra.custom };
}

module.exports = { loadThemes, packColours, sectionColours, pictureColours, contrast, checkPage };
