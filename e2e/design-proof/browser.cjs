/**
 * Node side of the design proof: loads the measuring scripts into an editor tab, measures, draws, and shoots.
 */
const { join } = require('node:path');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { settled, expect, laidOut, tools, panelTab, verifyNow } = require('../editor-server.cjs');

const SCRIPTS = ['measure.js', 'scales.js', 'rows.js', 'draw.js', 'legend.js', 'relate.js', 'relate-draw.js', 'relate-focus.js'].map((f) => join(__dirname, f));

/** Loads the scripts once per document. */
async function inject(page) {
  if (await page.evaluate(() => Boolean(window.__dp && window.__dp.drawRelFocus))) return;
  for (const path of SCRIPTS) await page.addScriptTag({ path });
}

async function setWidth(page, w) {
  await page.getByTestId('width-input').fill(String(w));
  await page.getByTestId('width-input').press('Enter');
  await settled(page);
  expect((await page.getByTestId('page').getAttribute('data-width')) === String(w), `canvas width is not ${w}`);
}

/** Opens one of the Tools menu's pages ('sample-page' or 'website-page') and waits for it. */
async function openPage(page, testId, blocks) {
  await tools(page);
  await page.getByTestId(testId).click();
  if (await page.getByTestId('tools-menu').isVisible()) await page.getByTestId('tools').click();
  await laidOut(page, blocks);
}

/** Picks a heuristic and a spacing density in the Style tab and asks the real verifier; returns its line without the timing. */
async function useHeuristic(page, key, blocks, density = 'normal') {
  await panelTab(page, 'style');
  await page.getByTestId(`proportion-${key}`).click();
  await page.getByTestId(`density-${density}`).click();
  await laidOut(page, blocks);
  const text = await verifyNow(page);
  if (await page.getByTestId('tools-menu').isVisible()) await page.getByTestId('tools').click();
  return text.replace(/^Verified:\s*/, '').replace(/\s*\(\d+ ms\)/, '').trim();
}

async function setPanels(page, shown) {
  for (const side of ['left', 'right']) {
    const hidden = await page.evaluate((s) => document.querySelector('.app').classList.contains(`no-${s}`), side);
    if (hidden === shown) await page.getByTestId(`toggle-${side}`).click();
  }
}

/** Measures and draws; returns the plain measurement and how far down the drawing reaches. */
async function measureAndDraw(page, design, info, options = {}) {
  await inject(page);
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(([d, i, o]) => {
    const m = window.__dp.measure(d);
    const bottom = window.__dp.draw(m, d, i, o);
    return { m: window.__dp.plain(m), bottom };
  }, [design, info, options]);
}

/**
 * Measures, works out the relationships and draws them: the whole page when `focus` is empty, else the one block.
 * Returns the counts, the relationship data without elements, and the drawing's vertical bounds in document px.
 */
async function relateAndDraw(page, design, info, focus) {
  await inject(page);
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(([d, i, f]) => {
    const m = window.__dp.measure(d);
    const rel = window.__dp.relate(m, d);
    const drawn = f ? window.__dp.drawRelFocus(m, rel, d, i, f) : { top: undefined, bottom: window.__dp.drawRelOverview(m, rel, d, i) };
    return { rel: window.__dp.relPlain(rel), ...drawn };
  }, [design, info, focus]);
}

/** The page's drawn extent and the overlay's, in document px. */
const extent = (page) => page.evaluate(() => {
  const p = document.querySelector('[data-testid=page]').getBoundingClientRect();
  return { left: p.left + scrollX, right: p.right + scrollX, top: p.top + scrollY, bottom: p.bottom + scrollY };
});

/** SHA-256 (first 16 hex digits) of the page data embedded in a downloaded page (layout included). */
function downloadHash(path) {
  const html = readFileSync(path, 'utf8');
  const data = html.match(/<script type="application\/json" id="page-data">([\s\S]*?)<\/script>/);
  expect(data, 'the download has no page data');
  return createHash('sha256').update(data[1]).digest('hex').slice(0, 16);
}

async function download(page, dir) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()]);
  const path = join(dir, file.suggestedFilename());
  await file.saveAs(path);
  return path;
}

module.exports = { inject, setWidth, openPage, useHeuristic, setPanels, measureAndDraw, relateAndDraw, extent, downloadHash, download };
