/**
 * The "Try another layout" picker for the e2e scripts: open it on a section, read its options, compare the canvas's
 * boxes with an option's solved boxes, and measure a switch between options on the canvas.
 */
const { scrollTo } = require('./section-reading.cjs');
const { expect, settled, selectBlock, laidOut, outlineIds } = require('./editor-server.cjs');

async function setWidth(page, w) {
  await page.getByTestId('width-input').fill(String(w));
  await page.getByTestId('width-input').press('Enter');
  await settled(page);
}

async function openPage(page, name) {
  await page.getByTestId('page-item').filter({ hasText: new RegExp(`^\\s*${name}\\s*$`) }).click();
  await settled(page);
  await laidOut(page, (await outlineIds(page)).length);
}

/** Selects a block of the section, opens the picker from the section bar and waits until every option is solved. */
/** Opens the picker on the block's section; waits for every layout, and unless `ready` only, every verdict. */
async function openPicker(page, blockId, timeout = 120_000, ready = false) {
  await selectBlock(page, blockId);
  await page.getByTestId('try-another').click();
  await page.getByTestId('layout-picker').waitFor();
  await page.waitForSelector('[data-testid=variant-status][data-pending="0"]', { timeout });
  if (!ready) await verified(page, timeout);
  return options(page);
}

/** "Try another layout" for the section shown in the bar: opens the picker and picks its first option after the current one. */
async function pickFirstOther(page, timeout = 120_000) {
  await page.getByTestId('try-another').click();
  await page.waitForSelector('[data-testid=variant-status][data-pending="0"]', { timeout });
  await verified(page, timeout);
  await page.getByTestId('variant-option').nth(1).click();
  await page.getByTestId('layout-picker').waitFor({ state: 'detached' });
  await settled(page);
}

const verified = (page, timeout = 120_000) => page.waitForSelector('[data-testid=variant-status][data-checking="0"]', { timeout });

/** The picker's options: key, label, whether current, violations, and the section's solved boxes by id. */
const options = (page) => page.$$eval('[data-testid=variant-option]', (els) => els.map((el) => ({
  key: el.dataset.key,
  label: el.dataset.label,
  current: el.dataset.current === 'true',
  violations: el.dataset.violations === undefined ? undefined : Number(el.dataset.violations),
  boxes: Object.fromEntries((el.dataset.boxes ?? '').split(';').filter(Boolean).map((part) => {
    const [id, rect] = part.split(':');
    return [id, rect.split(',').map(Number)];
  })),
})));

/** The canvas's drawn rectangles (left, top, width, height as styled, so the solved place even mid-animation). */
const canvasBoxes = (page, ids) => page.evaluate((list) => Object.fromEntries(list.flatMap((id) => {
  const el = document.querySelector(`[data-testid=page] .lp-box[data-block="${id}"]`);
  return el ? [[id, [el.style.left, el.style.top, el.style.width, el.style.height].map((v) => parseFloat(v))]] : [];
})), ids);

/** Whether the canvas draws every drawn box of the option where the option's solve put it (to half a pixel). */
async function canvasShows(page, option) {
  const ids = Object.keys(option.boxes);
  const drawn = await canvasBoxes(page, ids);
  const shared = ids.filter((id) => drawn[id]);
  const off = shared.filter((id) => option.boxes[id].some((v, i) => Math.abs(v - drawn[id][i]) > 0.5));
  return { ok: shared.length > 0 && off.length === 0, shared: shared.length, off };
}

/** Waits until the canvas shows the option (the page itself for the current one). */
async function previewed(page, option) {
  await page.waitForFunction((key) => {
    const p = document.querySelector('[data-testid=page]');
    return key === null ? !p?.hasAttribute('data-preview') : p?.getAttribute('data-preview') === key;
  }, option.current ? null : option.key, { timeout: 10_000 });
  const shows = await canvasShows(page, option);
  expect(shows.ok, `the canvas does not show ${option.label}: ${shows.shared} drawn, off: ${shows.off.join(', ')}`);
}

const stored = (page) => page.evaluate(() => {
  const index = JSON.parse(localStorage.getItem('layout-editor:index') ?? '{}');
  return localStorage.getItem(`layout-editor:page:${index.current}`) ?? '';
});

const undoDisabled = (page) => page.getByRole('button', { name: 'Undo' }).isDisabled();

/** Scrolls the canvas so the block's box is near its top. */
async function scrollToBlock(page, id) {
  const top = await page.evaluate((block) => parseFloat(document.querySelector(`[data-testid=page] .lp-box[data-block="${block}"]`)?.style.top ?? '0'), id);
  const scale = await page.evaluate(() => {
    const p = document.querySelector('[data-testid=page]');
    return p ? p.getBoundingClientRect().width / p.offsetWidth : 1;
  });
  await scrollTo(page, Math.max(0, top * scale - 80));
}

/**
 * Presses a key in the picker and measures the canvas switch: ms from the key to the new preview in the DOM and to
 * the next painted frame, then the animation's frames for `ms` (intervals, frames over 20 ms, long tasks) and the
 * main thread's busy time per frame from Chromium's own counters.
 */
async function measureSwitch(page, cdp, key, ms = 500) {
  const before = await metrics(cdp);
  await page.evaluate((span) => {
    const out = { key: 0, dom: 0, paint: 0, frames: [], long: 0 };
    window.__switch = out;
    document.addEventListener('keydown', () => { out.key = performance.now(); }, { capture: true, once: true });
    const target = document.querySelector('[data-testid=page]');
    const seen = new MutationObserver(() => {
      if (out.dom) return;
      out.dom = performance.now();
      requestAnimationFrame(() => { out.paint = performance.now(); });
      seen.disconnect();
    });
    seen.observe(target, { attributes: true, attributeFilter: ['data-preview'], subtree: false });
    new PerformanceObserver((list) => { for (const e of list.getEntries()) out.long += e.duration; }).observe({ type: 'longtask', buffered: false });
    let last = performance.now();
    const end = last + span;
    const tick = (t) => { out.frames.push(t - last); last = t; if (t < end) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }, ms);
  await page.keyboard.press(key);
  await page.waitForTimeout(ms + 100);
  const after = await metrics(cdp);
  const r = await page.evaluate(() => window.__switch);
  const frames = r.frames.slice(1);
  return {
    domMs: r.dom ? r.dom - r.key : undefined,
    paintMs: r.paint ? r.paint - r.key : undefined,
    frames: frames.length,
    maxFrameMs: Math.max(0, ...frames),
    slowFrames: frames.filter((f) => f > 20).length,
    longTaskMs: r.long,
    mainMsPerFrame: frames.length ? (after.TaskDuration - before.TaskDuration) * 1000 / frames.length : undefined,
  };
}

async function metrics(cdp) {
  const { metrics: list } = await cdp.send('Performance.getMetrics');
  return Object.fromEntries(list.map((m) => [m.name, m.value]));
}

module.exports = { verified, pickFirstOther, setWidth, openPage, openPicker, options, canvasBoxes, canvasShows, previewed, stored, undoDisabled, scrollToBlock, measureSwitch };
