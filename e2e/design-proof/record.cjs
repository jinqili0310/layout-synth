/**
 * The two design-proof recordings: a sweep of the viewport from 320 to 2560 px with the measured annotations
 * redrawn at every step, and an insert then delete with the layout hash shown before, between and after. Frames
 * are encoded by frames.cjs (mp4 or webm); without any ffmpeg, Playwright's own recorder writes a webm.
 */
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { basename, join } = require('node:path');
const { expect, laidOut, selectBlock, settled } = require('../editor-server.cjs');
const { designAt } = require('./model.cjs');
const { encoderFor, openEncoder, FPS } = require('./frames.cjs');
const { inject, setWidth, openPage, useHeuristic, setPanels, measureAndDraw, downloadHash, download } = require('./browser.cjs');

const SIZE = { width: 1600, height: 900 };

/** A tab on the editor whose `frame(page, n)` adds n frames of the page as it is now to the recording `name`. */
async function recorder(browser, url, out, name) {
  const encoder = encoderFor();
  const dir = mkdtempSync(join(tmpdir(), 'design-proof-'));
  const options = { viewport: SIZE, deviceScaleFactor: 1, acceptDownloads: true };
  const context = await browser.newContext(encoder ? options : { ...options, recordVideo: { dir, size: SIZE } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('dialog', (d) => d.accept());
  await page.goto(`${url}/?sample=engine&all=1`, { waitUntil: 'load' });
  const enc = encoder && openEncoder(encoder, join(out, name));
  const frame = enc ? enc.frame : (p, n = 1) => p.waitForTimeout((n * 1000) / FPS);
  return { context, page, dir, errors, frame, enc, path: join(out, `${name}.webm`) };
}

/** Closes the tab and the recording; returns the file name. */
async function finish(rec) {
  const video = rec.page.video();
  await rec.context.close();
  let file = rec.path;
  if (rec.enc) file = await rec.enc.close();
  else await video.saveAs(file);
  rmSync(rec.dir, { recursive: true, force: true });
  expect(rec.errors.length === 0, rec.errors.join('\n'));
  return basename(file);
}

/** Each row as lane, then each box's block, first and last column and font: what a ruler tick announces. */
function arrangement(m, design) {
  const { L, R } = design.grid;
  const byId = new Map(m.boxes.map((b) => [b.id, b]));
  return m.rows.map((r) => `${r.lane}[${r.ids.map((id) => {
    const b = byId.get(id);
    return `${id}:${L.indexOf(b.x)}-${R.indexOf(b.x + b.w)}:${b.font ?? ''}`;
  }).join(' ')}]`).join('|');
}

/** Ruler ticks of the open page, and how many widths one ruler pixel covers (ticks are at most one per pixel). */
const ticksOf = (page) => page.evaluate(() => {
  const ruler = document.querySelector('[data-testid=ruler-ticks]');
  const widths = [...ruler.querySelectorAll('.tick')].map((t) => Number(t.dataset.width));
  return { widths, slack: Math.ceil(2240 / Math.max(1, ruler.getBoundingClientRect().width)) };
});

async function sweepStep(rec, ctx, w) {
  const { page } = rec;
  await setWidth(page, w);
  const design = designAt('golden', w);
  const first = await measureAndDraw(page, design, ctx.info, { compact: true });
  const now = arrangement(first.m, design);
  const failures = first.m.failed.map((f) => `${w}: ${f}`);
  if (ctx.prev && now !== ctx.prev.arrangement) {
    const tick = ctx.ticks.widths.find((t) => t >= ctx.prev.w - ctx.ticks.slack && t <= w + ctx.ticks.slack);
    ctx.changes += 1;
    if (tick === undefined) failures.push(`${w}: the arrangement changed after ${ctx.prev.w} px with no ruler tick near`);
    ctx.banner = { ok: tick !== undefined, text: tick !== undefined ? `boxes jumped: ruler tick at ${tick} px ✓` : `boxes jumped after ${ctx.prev.w} px with no ruler tick ✗`, left: 8 };
  }
  if (ctx.banner) {
    await measureAndDraw(page, design, { ...ctx.info, banner: ctx.banner }, { compact: true });
    ctx.banner.left -= 1;
    if (ctx.banner.left <= 0) ctx.banner = undefined;
  }
  await rec.frame(page, ctx.banner && ctx.banner.left === 7 ? 4 : 1);
  ctx.prev = { w, arrangement: now };
  return failures;
}

async function recordSweep(browser, url, out, label) {
  const rec = await recorder(browser, url, out, 'sweep-320-2560');
  const { page } = rec;
  await openPage(page, 'sample-page', 13);
  const verifier = await useHeuristic(page, 'golden', 13);
  await setPanels(page, false);
  const ctx = { info: { heuristic: label, verifier }, ticks: await ticksOf(page), changes: 0 };
  const failures = [];
  const widths = [];
  for (let w = 320; w <= 2560; w = w === 2552 ? 2560 : w + 8) {
    widths.push(w);
    failures.push(...(await sweepStep(rec, ctx, w)));
    if (w === 2560) break;
  }
  await rec.frame(page, 15);
  const file = await finish(rec);
  return { file, widths: widths.length, changes: ctx.changes, ticks: ctx.ticks.widths.length, failures };
}

/** Hashes of the measured boxes at a few widths, then back to `w`. */
async function boxHashes(page, w) {
  await inject(page);
  const out = [];
  for (const at of [390, 1023, 1920, w]) {
    await setWidth(page, at);
    out.push(await page.evaluate(() => window.__dp.hashBoxes()));
  }
  return out.join('-');
}

async function snapshot(page, tmp, w) {
  await settled(page);
  return { layout: downloadHash(await download(page, tmp)), boxes: await boxHashes(page, w) };
}

/** Removes the overlay, so frames of the editor being used never show a drawing measured before a scroll. */
async function interact(rec, action, frames = 8) {
  await rec.page.evaluate(() => document.getElementById('dp-overlay')?.remove());
  await action();
  await rec.frame(rec.page, frames);
}

async function show(rec, info, banner, frames) {
  await measureAndDraw(rec.page, designAt('golden', 1315), { ...info, banner }, { compact: true });
  await rec.frame(rec.page, frames);
}

async function recordInsertDelete(browser, url, out, label) {
  const rec = await recorder(browser, url, out, 'insert-delete');
  const { page } = rec;
  const tmp = mkdtempSync(join(tmpdir(), 'design-proof-dl-'));
  await openPage(page, 'sample-page', 13);
  const info = { heuristic: label, verifier: await useHeuristic(page, 'golden', 13) };
  await setWidth(page, 1315);
  const before = await snapshot(page, tmp, 1315);
  await show(rec, info, { ok: true, text: `before · layout #${before.layout} · boxes #${before.boxes.slice(0, 16)}` }, 25);
  await interact(rec, () => selectBlock(page, 's5'));
  await interact(rec, () => page.getByTestId('plus-bottom').click());
  await interact(rec, async () => {
    await page.getByTestId('add-card').click();
    await laidOut(page, 14);
  });
  const inserted = await snapshot(page, tmp, 1315);
  await show(rec, info, { ok: true, soft: true, text: `card inserted · layout #${inserted.layout} (changed)` }, 25);
  const added = await page.locator('[data-testid=outline-item].on').getAttribute('data-block-id');
  await interact(rec, () => selectBlock(page, added));
  await interact(rec, async () => {
    await page.getByTestId('selection').getByRole('button', { name: 'Delete' }).click();
    await laidOut(page, 13);
  });
  const after = await snapshot(page, tmp, 1315);
  const same = after.layout === before.layout && after.boxes === before.boxes;
  await show(rec, info, { ok: same, text: `card deleted · layout #${after.layout} ${same ? '= before ✓, boxes at 390/1023/1920/1315 = before ✓' : '≠ before ✗'}` }, 35);
  rmSync(tmp, { recursive: true, force: true });
  const file = await finish(rec);
  expect(after.boxes === before.boxes, `measured boxes differ: ${before.boxes} vs ${after.boxes}`);
  return { file, before: before.layout, inserted: inserted.layout, after: after.layout, boxesBefore: before.boxes, boxesAfter: after.boxes };
}

module.exports = { recordSweep, recordInsertDelete };
