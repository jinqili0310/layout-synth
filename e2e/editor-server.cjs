/**
 * The layout editor for the e2e scripts: uses EDITOR_URL (or a server already answering on port 3002) when there is
 * one, otherwise starts `vite` for apps/editor and stops it again at the end.
 */
const { spawn } = require('node:child_process');
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');

const PORT = 3002;
const ROOT = join(__dirname, '..');

async function answers(url) {
  try {
    const res = await fetch(url);
    return res.ok;
  } catch {
    return false;
  }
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

/** Waits until the worker has answered every request the editor sent. */
async function settled(page, timeout = 60_000) {
  await page.waitForFunction(() => document.querySelector('[data-testid=status]')?.getAttribute('data-busy') === '0', null, { timeout });
  await page.waitForTimeout(120);
  await page.waitForFunction(() => document.querySelector('[data-testid=status]')?.getAttribute('data-busy') === '0', null, { timeout });
}

/** Where the e2e scripts save their screenshots of key steps. */
const SHOTS = join(ROOT, 'docs', 'layout', 'e2e-screenshots', '05');

/** Saves a screenshot of the page, or of one element, once fonts and pictures have settled. */
async function shoot(page, name, target) {
  mkdirSync(SHOTS, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode().catch(() => undefined))));
  await page.mouse.move(0, 0);
  await page.waitForTimeout(150);
  const path = join(SHOTS, name);
  if (target) await target.screenshot({ path, animations: 'disabled', caret: 'hide' });
  else await page.screenshot({ path, animations: 'disabled', caret: 'hide' });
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
  expect(text.includes(`${n} of ${n} blocks laid out`), `status: ${text}`);
  return text;
}

/** Presses Verify and returns the verifier's result line once it has answered. */
async function verifyNow(page, timeout = 60_000) {
  await page.getByTestId('verify').click();
  await page.waitForFunction(() => /Verified|violation|error/.test(document.querySelector('[data-testid=verify-result]')?.textContent ?? ''), null, { timeout });
  return page.getByTestId('verify-result').innerText();
}

module.exports = { startEditor, stepper, expect, settled, shoot, openTab, laidOut, verifyNow };
