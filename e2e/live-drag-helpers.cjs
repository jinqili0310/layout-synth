/**
 * Helpers of e2e/builder-07-live-drag.cjs: page loads with the verifier on, waits for a settled layout, the debounced
 * save and a live frame, storage snapshots, and holding a block mid-drag.
 */
const { join } = require('node:path');
const { settled, boxOf } = require('./editor-server.cjs');

const SHOTS = join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-07-live-drag');
/** The verifier's counts over every page load of the run (?live-verify checks each shown frame; a load resets them). */
const checks = { frames: 0, verified: 0, violations: 0 };

async function tally(page) {
  const r = await page.evaluate(() => window.__liveDrag && { frames: window.__liveDrag.stats.frames, verified: window.__liveDrag.verified, violations: window.__liveDrag.violations }).catch(() => undefined);
  if (!r) return;
  checks.frames += r.frames;
  checks.verified += r.verified;
  checks.violations += r.violations;
}

const geometry = (page) => page.locator('[data-testid=page] .lp-box').evaluateAll((els) => els
  .map((el) => [el.dataset.block, el.style.left, el.style.top, el.style.width, el.style.height].join(' ')).sort().join('\n'));
/**
 * What the editor stored, less its once-only hint flags (the first drag marks the snap hint seen; no page change),
 * with each page as the editor reads it back: a stored `theme` equal to the default pack is dropped on reading
 * (model/storage.ts), so the starter seed and its first save are the same page.
 */
const stored = (page) => page.evaluate(() => JSON.stringify(Object.keys(localStorage).filter((k) => !/-seen$|first-steps$/.test(k)).sort().map((k) => {
  const text = localStorage.getItem(k);
  if (!k.startsWith('layout-editor:page:')) return [k, text];
  const { theme, ...rest } = JSON.parse(text);
  return [k, JSON.stringify(theme === 'letter' ? rest : { theme, ...rest })];
})));
/** The lines of layout `a` that are not in `b`, for a failure message. */
const lines = (a, b) => a.split('\n').filter((l) => !b.split('\n').includes(l)).slice(0, 4).join('; ');
const frame = (page) => page.getByTestId('live-frame').evaluate((el) => ({ ...el.dataset }));
const held = (page, name) => page.getByTestId('canvas').screenshot({ path: join(SHOTS, name), animations: 'disabled', caret: 'hide' });

/** Settled, and the drawn layout no longer changes (pictures that load can still move boxes after the solve). */
async function stable(page) {
  await settled(page);
  let last = await geometry(page);
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(250);
    const now = await geometry(page);
    if (now === last) return now;
    last = now;
  }
  throw new Error('the layout does not settle');
}

async function fresh(page, url, width) {
  await tally(page);
  await page.goto(`${url}/?w=${width}&live-verify`, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await stable(page);
}

/** Waits out the editor's debounced save (useDocuments.ts SAVE_DELAY_MS): the top bar reads "Saved" again. */
async function saved(page) {
  await page.waitForTimeout(350);
  await page.waitForFunction(() => document.querySelector('[data-testid=save-state]')?.textContent?.startsWith('Saved'), null, { timeout: 5_000 });
}

/** Scrolls `id` into view and waits for the boxes drawn there (the canvas draws only those near the view). */
async function scrolledTo(page, id) {
  await boxOf(page, id).scrollIntoViewIfNeeded();
  return stable(page);
}

async function undo(page) {
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press('ControlOrMeta+z');
  await settled(page);
  await saved(page);
}

/** Waits until the canvas draws the live frame for a gesture key matching `test`, then returns its data. */
async function liveFrame(page, test) {
  // An editor without live drag (01a64cd) has no marker: give it time, then let the layout checks say what it shows.
  if ((await page.getByTestId('live-frame').count()) === 0) {
    await page.waitForTimeout(1500);
    return {};
  }
  await page.waitForFunction((src) => {
    const el = document.querySelector('[data-testid=live-frame]');
    return el?.dataset.active === '1' && new RegExp(src).test(el.dataset.key ?? '');
  }, test.source, { timeout: 10_000 });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return frame(page);
}

/** A live frame for `test`, and then no newer one for 400 ms: the frame of where the pointer came to rest. */
async function restingFrame(page, test) {
  let last = await liveFrame(page, test);
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(400);
    const now = await frame(page);
    if (now.key === last.key) return now;
    last = now;
  }
  throw new Error('the live frame does not come to rest');
}

/** Presses on `id` and moves onto the top edge of `onto`, holding the button. */
async function hold(page, id, onto) {
  await boxOf(page, id).scrollIntoViewIfNeeded();
  const from = await boxOf(page, id).boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + Math.min(from.height / 2, 30));
  await page.mouse.down();
  const to = await boxOf(page, onto).boundingBox();
  await page.mouse.move(to.x + to.width / 2, to.y + 3, { steps: 16 });
}

module.exports = { SHOTS, checks, tally, geometry, stored, lines, frame, held, stable, fresh, saved, scrolledTo, undo, liveFrame, restingFrame, hold };
