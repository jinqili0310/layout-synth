/**
 * The layout editor for the e2e scripts: uses EDITOR_URL (or a server already answering on port 3002) when there is
 * one, otherwise starts `vite` for apps/editor and stops it again at the end.
 */
const { spawn } = require('node:child_process');
const { mkdirSync } = require('node:fs');
const http = require('node:http');
const { join } = require('node:path');

const PORT = 3002;
const ROOT = join(__dirname, '..');

/**
 * node:http rather than fetch: Node 26's built-in fetch can throw "setTypeOfService EINVAL" from a socket callback
 * while vite is starting, which no try/catch around the call can catch and which ends the whole e2e chain.
 */
function answers(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode !== undefined && res.statusCode >= 200 && res.statusCode < 300);
    });
    req.setTimeout(5_000, () => req.destroy());
    req.on('error', () => resolve(false));
  });
}

async function startEditor() {
  const given = process.env.EDITOR_URL;
  if (given) return { url: given, stop: async () => undefined };
  const url = `http://localhost:${PORT}`;
  if (await answers(url)) return { url, stop: async () => undefined };
  const vite = join(ROOT, 'node_modules', '.bin', 'vite');
  const child = spawn(vite, ['--port', String(PORT), '--strictPort'], { cwd: join(ROOT, 'apps', 'editor'), stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', (d) => { output += d; });
  child.stderr.on('data', (d) => { output += d; });
  const deadline = Date.now() + 60_000;
  while (!(await answers(url))) {
    if (child.exitCode !== null || Date.now() > deadline) {
      child.kill();
      throw new Error(`the editor did not start:\n${output}`);
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  const stop = () => new Promise((resolve) => {
    if (child.exitCode !== null) return resolve();
    child.once('exit', () => resolve());
    child.kill();
  });
  return { url, stop };
}

/** Prints a ✓/✗ line per step and keeps the results; a failed step does not stop the later ones. */
function stepper() {
  const results = [];
  const step = async (name, fn) => {
    try {
      const detail = await fn();
      results.push({ name, ok: true });
      console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ''}`);
    } catch (e) {
      results.push({ name, ok: false, detail: e.message });
      console.log(`  ✗ ${name} — ${e.message.split('\n')[0]}`);
    }
  };
  return { results, step };
}

const expect = (cond, message) => { if (!cond) throw new Error(message); };

/** The number of the page the status line describes; each new page the editor lays out gets the next one. */
const pageSeq = async (page) => Number(await page.getByTestId('status').getAttribute('data-seq'));

/**
 * Waits until the drawn layout is the worker's answer for the current page: the last input has been rendered
 * (two animation frames), then the status line's data-busy is 0, which the editor sets only once the current
 * page has been sent to the worker and every request is answered. With `since`, also waits for a page newer
 * than page number `since` (from pageSeq).
 */
async function settled(page, timeout = 60_000, since = null) {
  // A reload in between (the dev server's) only means there is no input left to render.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))).catch(() => undefined);
  await page.waitForFunction((after) => {
    const status = document.querySelector('[data-testid=status]');
    return status?.getAttribute('data-busy') === '0' && (after === null || Number(status.getAttribute('data-seq')) > after);
  }, since, { timeout });
}

/** Whether a status line says `done` of `total` blocks are laid out (so "1 of 1" does not match "11 of 11"). */
const saysLaidOut = (text, done, total = done) => new RegExp(`(?<!\\d)${done} of ${total} blocks laid out`).test(text);

/** Where the e2e scripts save their screenshots of key steps: docs/layout/e2e-screenshots/<layer>/. */
let SHOTS = join(ROOT, 'docs', 'layout', 'e2e-screenshots', '05');
function useShots(layer) { SHOTS = join(ROOT, 'docs', 'layout', 'e2e-screenshots', layer); }

/** Saves a screenshot of the page (or of its `clip` rectangle), or of one element, once fonts and pictures have settled. */
async function shoot(page, name, target, clip) {
  mkdirSync(SHOTS, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode().catch(() => undefined))));
  await page.mouse.move(0, 0);
  await page.waitForTimeout(150);
  const path = join(SHOTS, name);
  if (target) await target.screenshot({ path, animations: 'disabled', caret: 'hide' });
  else await page.screenshot({ path, clip, animations: 'disabled', caret: 'hide' });
  return name;
}

/** A new browser context and tab on the editor; page errors and console errors are collected in `errors`. */
async function openTab(browser, url, viewport = { width: 1280, height: 800 }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('dialog', (d) => d.accept());
  await page.goto(url, { waitUntil: 'load' });
  return { context, page, errors };
}

/** Waits for the worker, then checks the status line says all `n` blocks are laid out; returns the status. */
async function laidOut(page, n, timeout) {
  await settled(page, timeout);
  const text = await page.getByTestId('status').innerText();
  expect(saysLaidOut(text, n), `status: ${text}`);
  return text;
}

/**
 * Turns on developer mode (R52) in the open tab without a reload: the flag the editor keeps for `?dev=1`, then the
 * storage event another tab's change would send, which the editor listens to.
 */
async function devMode(page) {
  await page.evaluate(() => {
    if (localStorage.getItem('layout-editor:dev') === '1') return;
    localStorage.setItem('layout-editor:dev', '1');
    window.dispatchEvent(new StorageEvent('storage', { key: 'layout-editor:dev', newValue: '1', storageArea: localStorage }));
  });
}

/** Opens the Tools menu, in developer mode for its engine and test tools, unless it is open; returns the menu. */
async function tools(page) {
  await devMode(page);
  const button = page.getByTestId('tools');
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
  return page.getByTestId('tools-menu');
}

/** Shows a tab of the right panel: 'add', 'block' or 'style'. */
async function panelTab(page, tab) {
  await page.getByTestId(`tab-${tab}`).click();
}

/** Block ids in page order, from the outline of the left sidebar. */
const outlineIds = (page) => page.getByTestId('outline-item').evaluateAll((els) => els.map((el) => el.dataset.blockId));

/** Block ids of the drawn boxes, top to bottom then left to right. */
const drawnIds = (page) => page.locator('[data-testid=page] .lp-box').evaluateAll((els) => els
  .map((el) => ({ id: el.dataset.block, y: Math.round(el.getBoundingClientRect().top), x: el.getBoundingClientRect().left }))
  .sort((a, b) => a.y - b.y || a.x - b.x).map((b) => b.id));

/** Selects a block by clicking it in the outline. */
async function selectBlock(page, id) {
  await page.locator(`[data-testid=outline-item][data-block-id="${id}"]`).click();
  await page.locator(`[data-testid=selection]`).waitFor();
}

/** Opens a side panel item row (R51, ItemRows.tsx) by its summary, unless it is open already. */
async function openItem(summary) {
  if ((await summary.getAttribute('aria-expanded')) !== 'true') await summary.click();
  await summary.locator('xpath=ancestor::li[1]').locator('.item-body').waitFor();
}

/** The drawn box of a block. */
const boxOf = (page, id) => page.locator(`[data-testid=page] .lp-box[data-block="${id}"]`);

/** Presses Verify and returns the verifier's result line once it has answered. */
async function verifyNow(page, timeout = 60_000) {
  await tools(page);
  await page.getByTestId('verify').click();
  await page.waitForFunction(() => /Verified|violation|error/.test(document.querySelector('[data-testid=verify-result]')?.textContent ?? ''), null, { timeout });
  return page.getByTestId('verify-result').innerText();
}

module.exports = { startEditor, stepper, expect, settled, pageSeq, saysLaidOut, shoot, useShots, openTab, laidOut, verifyNow, tools, devMode, panelTab, outlineIds, drawnIds, selectBlock, boxOf, openItem };
