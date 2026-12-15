/**
 * Relationship screenshots: for every heuristic, a full-page overview (nesting d0 page → d4 part, sibling chips,
 * per-row and per-section ratios) and one shot per chosen block, with lines to its siblings, parents and parts.
 * Every number is measured from the DOM. Governed relationships (SPEC 11) are rules and fail the step; the others
 * are drawn grey with the reason SPEC 11 gives and counted.
 */
const { join } = require('node:path');
const { openTab, expect } = require('../editor-server.cjs');
const { designAt, PRESET_KEYS } = require('./model.cjs');
const { setWidth, openPage, useHeuristic, setPanels, relateAndDraw, extent } = require('./browser.cjs');

const WIDTH = 1315;
const SIDE = 400;
const VIEW_WIDTH = WIDTH + 64 + 2 * (SIDE + 80);
const PAGES = [
  { name: 'sample', testId: 'sample-page', blocks: 13, focus: ['s2', 's4', 's6'] },
  { name: 'website', testId: 'website-page', blocks: 12, focus: ['w3', 'w8'] },
];

/** Draws twice (the window grows to hold the notes first) and saves the clip around the page and its notes. */
async function relShot(page, out, design, info, focus, file) {
  const first = await relateAndDraw(page, design, info, focus);
  const box = await extent(page);
  await page.setViewportSize({ width: VIEW_WIDTH, height: Math.ceil(Math.max(first.bottom, box.bottom) + 120) });
  const drawn = await relateAndDraw(page, design, info, focus);
  const at = await extent(page);
  const top = Math.max(0, focus ? drawn.top - 8 : at.top - 48);
  const bottom = focus ? drawn.bottom + 16 : Math.max(drawn.bottom, at.bottom) + 40;
  const clip = { x: at.left - SIDE, y: top, width: at.right - at.left + 2 * SIDE + 60, height: bottom - top };
  await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode().catch(() => undefined))));
  await page.mouse.move(0, 0);
  await page.screenshot({ path: join(out, file), clip, type: 'jpeg', quality: 82, animations: 'disabled', caret: 'hide' });
  return drawn.rel;
}

function record(list, file, spec, key, focus, rel) {
  const c = rel.counts;
  const unaligned = rel.siblings.flatMap((s) => s.checks.filter((x) => !x.ok && /first baselines/.test(x.text)).map((x) => `${s.a}:${s.b} ${x.text}`));
  list.push({ file, page: spec.name, heuristic: key, width: WIDTH, focus: focus || 'overview', rules: c.rules, ruleFails: c.ruleFails, greys: c.greys, reasons: c.reasons, unaligned });
}

async function heuristicRelations(page, out, spec, key, info, list) {
  const design = designAt(key, WIDTH);
  const overview = `rel-${spec.name}-${key}-overview.jpg`;
  record(list, overview, spec, key, undefined, await relShot(page, out, design, info, undefined, overview));
  for (const id of spec.focus) {
    const file = `rel-${spec.name}-${key}-${id}.jpg`;
    record(list, file, spec, key, id, await relShot(page, out, design, info, id, file));
  }
}

/** Shoots every page × heuristic; returns one entry per screenshot. */
async function relationShots(browser, url, out, labels) {
  const { context, page, errors } = await openTab(browser, `${url}/?sample=engine&all=1`, { width: VIEW_WIDTH, height: 1000 });
  const list = [];
  try {
    for (const spec of PAGES) {
      await openPage(page, spec.testId, spec.blocks);
      for (const key of PRESET_KEYS) {
        const verifier = await useHeuristic(page, key, spec.blocks);
        await setPanels(page, false);
        await setWidth(page, WIDTH);
        await heuristicRelations(page, out, spec, key, { heuristic: labels[key], verifier }, list);
        await setPanels(page, true);
      }
    }
    expect(errors.length === 0, errors.join('\n'));
  } finally {
    await context.close();
  }
  return list;
}

module.exports = { relationShots };
