/**
 * Live drag (R43, docs/editor/grid.md "Live drag"): while a drag is held on the canvas, the page shows the layout
 * the drop would give, re-solved by the solver, and the drop commits exactly that.
 *
 *   node e2e/builder-07-live-drag.cjs
 *
 * On a fresh Home (the starter site), at page widths 1440 and 820, with `?live-verify` (every shown frame is checked
 * by the verifier):
 *   1. Moving a block of "This week" above another: before the pointer is let go, the sibling blocks have moved,
 *      nothing is stored, and the drop commits the identical layout; a reload (a full solve from scratch) draws it
 *      again, so the preview was the solver's layout for the target. Undo restores the identical pre-drag layout
 *      and storage.
 *   2. Escape, mid-drag, restores the original layout at once and stores nothing.
 *   3. Resizing the hero by its corner: mid-drag its width steps through the snapped spans (the live frame is the
 *      snap line's span) and its row re-flows; the drop commits that width and span hint, undo restores it.
 *   4. Dragging a row gap and adding a block from the Add tab also preview live and commit what they showed.
 *   5. Every shown frame has 0 violations; frame timings are printed (and written to the screenshots folder).
 * Mid-drag screenshots at 1440 and 390 go to docs/layout/e2e-screenshots/builder-07-live-drag/. LIVE_BIG=1 also
 * times a 1,000-block random page. No page error and no console error is allowed.
 */
const { chromium } = require('playwright');
const { writeFileSync, mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { startEditor, stepper, expect, settled, useShots, boxOf, selectBlock, tools, laidOut, panelTab } = require('./editor-server.cjs');
const { startProbe, stopProbe, describe } = require('./live-drag-probe.cjs');
const { SHOTS, checks, tally, geometry, stored, lines, frame, held, stable, fresh, saved, scrolledTo, undo, liveFrame, restingFrame, hold } = require('./live-drag-helpers.cjs');

useShots('builder-07-live-drag');
const timings = {};

async function stepMove(page, url, width) {
  await fresh(page, url, width);
  await scrolledTo(page, 'home-ridge');
  const before = { geometry: await geometry(page), stored: await stored(page) };
  await startProbe(page);
  await hold(page, 'home-ridge', 'home-house-pic');
  const f = await liveFrame(page, /^move:home-ridge:.*"home-house-pic".*"before"/);
  const mid = await geometry(page);
  expect(mid !== before.geometry, 'mid-drag, the page still shows the layout from before the drag');
  const moved = mid.split('\n').filter((line) => !before.geometry.split('\n').includes(line)).map((l) => l.split(' ')[0]);
  expect(moved.some((id) => id !== 'home-ridge'), `no sibling moved mid-drag: ${moved.join(', ')}`);
  expect(await stored(page) === before.stored, 'something was stored mid-drag');
  if (width === 1440) await held(page, 'move-mid-drag-1440.png');
  await page.mouse.up();
  await settled(page);
  timings[`move ${width}`] = await stopProbe(page);
  await saved(page);
  expect(await geometry(page) === mid, 'the drop committed a layout other than the one previewed');
  expect(await stored(page) !== before.stored, 'the drop stored nothing');
  await undo(page);
  const undone = await geometry(page);
  expect(undone === before.geometry, `undo did not restore the identical layout: ${lines(undone, before.geometry)}`);
  expect(await stored(page) === before.stored, 'undo did not restore the stored page');
  return { f, mid, moved, before };
}

async function stepReload(page, url, width, mid) {
  await hold(page, 'home-ridge', 'home-house-pic');
  await liveFrame(page, /^move:home-ridge:.*"home-house-pic"/);
  expect(await geometry(page) === mid, 'the same drag previewed a different layout');
  await page.mouse.up();
  await settled(page);
  await tally(page);
  await page.goto(`${url}/?w=${width}&live-verify`, { waitUntil: 'load' });
  await settled(page);
  const full = await scrolledTo(page, 'home-ridge');
  // The canvas draws only the boxes near the view, so compare the boxes both draw (most of them).
  const ids = (g) => new Map(g.split('\n').map((l) => [l.split(' ')[0], l]));
  const [a, b] = [ids(full), ids(mid)];
  const both = [...a.keys()].filter((id) => b.has(id));
  expect(both.length >= 8, `too few boxes drawn in both: ${both.length}`);
  const off = both.filter((id) => a.get(id) !== b.get(id));
  expect(off.length === 0, `a full solve of the committed page differs from the preview: ${off.map((id) => `${a.get(id)} vs ${b.get(id)}`).join('; ')}`);
  return `a full solve after a reload draws the previewed layout (${both.length} boxes compared)`;
}

async function stepEscape(page, url, width) {
  await fresh(page, url, width);
  await scrolledTo(page, 'home-ridge');
  const before = { geometry: await geometry(page), stored: await stored(page) };
  await hold(page, 'home-ridge', 'home-house-pic');
  await liveFrame(page, /^move:home-ridge/);
  expect(await geometry(page) !== before.geometry, 'nothing was previewed');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('[data-testid=live-frame]')?.dataset.active === '0', null, { timeout: 5_000 });
  const back = await geometry(page);
  expect(back === before.geometry, `Escape did not restore the layout before the pointer was let go: ${lines(back, before.geometry)}`);
  await page.mouse.up();
  await settled(page);
  expect(await geometry(page) === before.geometry, 'Escape still changed the layout');
  expect(await stored(page) === before.stored, 'Escape stored a change');
  return 'restored at once; nothing stored';
}

const heroWidth = (page) => boxOf(page, 'home-hero').evaluate((el) => el.style.width);

async function stepResize(page, url, width) {
  await fresh(page, url, width);
  const before = { geometry: await geometry(page), width: await heroWidth(page) };
  await selectBlock(page, 'home-hero');
  await startProbe(page);
  const h = await page.getByTestId('resize-corner').boundingBox();
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  const seen = [];
  for (let dx = 20; dx <= 120; dx += 20) {
    await page.mouse.move(h.x + h.width / 2 - dx, h.y + h.height / 2, { steps: 3 });
    const span = await page.getByTestId('snap-line').getAttribute('data-twelfths');
    await liveFrame(page, new RegExp(`^resize:home-hero:${span}$`));
    seen.push({ span, width: await heroWidth(page) });
  }
  const spans = new Set(seen.map((s) => s.span));
  expect(spans.size >= 2, `the snap did not change: ${JSON.stringify(seen)}`);
  expect(new Set(seen.map((s) => s.width)).size >= 2 && seen.some((s) => s.width !== before.width), `the width did not follow the snap: ${JSON.stringify(seen)}`);
  const mid = await geometry(page);
  const last = seen[seen.length - 1];
  if (width === 1440) await held(page, 'resize-mid-drag-1440.png');
  await page.mouse.up();
  await settled(page);
  timings[`resize ${width}`] = await stopProbe(page);
  expect(await geometry(page) === mid, 'the drop committed a width other than the one previewed');
  await undo(page);
  expect(await geometry(page) === before.geometry, 'undo did not restore the identical layout');
  return seen.map((s) => `${s.span}/12 → ${s.width}`).join(', ');
}

async function stepGap(page, url, width) {
  await fresh(page, url, width);
  const before = await geometry(page);
  await startProbe(page);
  const hit = page.locator('[data-testid=gap-hit][data-role=rowGap]').first();
  await hit.scrollIntoViewIfNeeded();
  const box = await hit.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + Math.min(box.height / 2, 120));
  const handle = page.locator(`[data-testid=gap-handle][data-key="${await hit.getAttribute('data-key')}"]`);
  await handle.waitFor({ timeout: 2_000 });
  const at = await handle.boundingBox();
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2 + 14, { steps: 12 });
  await restingFrame(page, /^gap:/);
  const mid = await geometry(page);
  expect(mid !== before, 'mid-drag, the page does not show the new gap');
  await page.mouse.up();
  await settled(page);
  timings[`gap ${width}`] = await stopProbe(page);
  expect(await geometry(page) === mid, 'the drop committed a gap other than the one previewed');
  await undo(page);
  expect(await geometry(page) === before, 'undo did not restore the identical layout');
  return 'previewed, committed and undone';
}

async function stepAdd(page, url, width) {
  await fresh(page, url, width);
  const before = await geometry(page);
  await panelTab(page, 'add');
  const source = await page.getByTestId('add-text').boundingBox();
  await boxOf(page, 'home-banner').scrollIntoViewIfNeeded();
  const to = await boxOf(page, 'home-week').boundingBox();
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + 3, { steps: 16 });
  await liveFrame(page, /^add:/);
  const mid = await geometry(page);
  // Playwright sends no dragover while the pointer rests, so the drop needs a fresh one, as a browser would send.
  for (const dx of [2, 4]) await page.mouse.move(to.x + to.width / 2 + dx, to.y + 3);
  // Count new block ids, not lines: the canvas draws only boxes near the view, so a box can leave the drawn set.
  const ids = (g) => new Set(g.split('\n').map((l) => l.split(' ')[0]));
  const had = ids(before);
  const added = [...ids(mid)].filter((id) => !had.has(id)).length;
  expect(added === 1, `mid-drag, the page shows ${added} new blocks, not 1`);
  await page.mouse.up();
  await settled(page);
  const dropped = await geometry(page);
  expect(dropped === mid, `the drop added the block somewhere other than previewed: ${lines(dropped, mid)} / ${lines(mid, dropped)}`);
  return 'the new block is drawn in place before the drop, and lands there';
}

async function stepClean(page) {
  await tally(page);
  const { frames, verified, violations } = checks;
  checks.frames = checks.verified = checks.violations = 0;
  expect(verified > 0, 'no frame was verified');
  expect(verified === frames, `${frames} frames were shown but ${verified} verified`);
  expect(violations === 0, `${violations} violations over ${verified} frames`);
  return `${verified} of ${frames} shown frames verified, 0 violations`;
}

async function shot390(page, url) {
  await fresh(page, url, 390);
  // Only the boxes near the view are drawn; these two are near the top at 390.
  await hold(page, 'home-house', 'home-house-pic');
  await liveFrame(page, /^move:home-house:/);
  await held(page, 'move-mid-drag-390.png');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  return 'move-mid-drag-390.png';
}

/** Holds `id` and visits the top and bottom edge of each of `ids` in turn, pausing on each: one target change each. */
async function sweep(page, id, ids, pause) {
  const from = await boxOf(page, id).boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + Math.min(from.height / 2, 30));
  await page.mouse.down();
  for (const other of ids) {
    const b = await boxOf(page, other).boundingBox();
    if (!b || b.y < 0 || b.y + b.height > 900) continue;
    for (const y of [b.y + 3, b.y + b.height - 3]) {
      await page.mouse.move(b.x + b.width / 2, y, { steps: 4 });
      await page.waitForTimeout(pause);
    }
  }
  await page.keyboard.press('Escape');
  await page.mouse.up();
}

async function stepTiming(page, url) {
  await fresh(page, url, 1440);
  const ids = await page.locator('[data-testid=page] .lp-box').evaluateAll((els) => els.map((el) => el.dataset.block));
  await startProbe(page);
  await sweep(page, 'home-ridge', ids.filter((id) => id !== 'home-ridge'), 250);
  timings['sweep Home 1440'] = await stopProbe(page);
  const t = timings['sweep Home 1440'];
  expect(t.reflow.n >= 5, `only ${t.reflow.n} target changes were timed`);
  return describe(t);
}

async function stepBig(page, url) {
  await fresh(page, url, 1440);
  await tools(page);
  await page.getByLabel('Random page size').selectOption('1000');
  await page.getByTestId('random-page').click();
  await laidOut(page, 1000, 120_000);
  await stable(page);
  await page.waitForTimeout(3000);
  const ids = (await page.locator('[data-testid=page] .lp-box').evaluateAll((els) => els.map((el) => el.dataset.block))).filter((id) => !id.startsWith('site-'));
  await startProbe(page);
  await sweep(page, ids[0], ids.slice(1), 400);
  timings['sweep 1000 blocks 1440'] = await stopProbe(page);
  const t = timings['sweep 1000 blocks 1440'];
  expect(t.reflow.n >= 3, `only ${t.reflow.n} target changes were timed`);
  expect(t.frameGap.max < 1000, `the page froze for ${t.frameGap.max} ms`);
  return describe(t);
}

async function run(page, url, step) {
  for (const width of [1440, 820]) {
    let move;
    await step(`${width}: mid-drag the siblings re-flow; the drop commits that layout; undo restores it`, async () => {
      move = await stepMove(page, url, width);
      return `${move.moved.length} boxes moved to ${move.f.key}, previewed in ${move.f.ms} ms`;
    });
    await step(`${width}: the preview is the solver's layout for the target`, () => stepReload(page, url, width, move.mid));
    await step(`${width}: Escape cancels mid-drag`, () => stepEscape(page, url, width));
    await step(`${width}: mid-resize the width shows the snapped span`, () => stepResize(page, url, width));
    await step(`${width}: a gap drag previews live`, () => stepGap(page, url, width));
    await step(`${width}: adding from the Add tab previews the block in place`, () => stepAdd(page, url, width));
    await step(`${width}: every shown frame has 0 violations`, () => stepClean(page));
  }
  await step('mid-drag screenshot at 390', () => shot390(page, url));
  await step('frame timing on Home at 1440, over many target changes', () => stepTiming(page, url));
  if (process.env.LIVE_BIG) await step('a 1,000-block random page stays responsive (throttled)', () => stepBig(page, url));
}

async function main() {
  const server = await startEditor();
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  const { results, step } = stepper();
  try {
    await run(page, server.url, step);
    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.join('\n'));
      return 'none';
    });
  } finally {
    await browser.close();
    await server.stop();
  }
  for (const [name, t] of Object.entries(timings)) console.log(`  timing ${name}: ${describe(t)}`);
  mkdirSync(SHOTS, { recursive: true });
  if (process.env.LIVE_TIMINGS) writeFileSync(process.env.LIVE_TIMINGS, JSON.stringify(timings, null, 2));
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
