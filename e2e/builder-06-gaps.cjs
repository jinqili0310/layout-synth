/**
 * Gaps stay quiet and stay in empty space, end to end in a real browser (docs/editor/spacing.md).
 *
 *   node e2e/builder-06-gaps.cjs
 *
 * What it checks:
 *   1. Sweeping the pointer across the sample page at normal speed (30 px steps every 16 ms) never draws more than one
 *      gap outline and never a label: a gap only shows after the pointer rests on it.
 *   2. On the website sample (a full-width menu bar, banner and footer, rows of uneven heights), at three widths and two
 *      zoom levels: no gap hit zone covers a drawn block at rest, and while a block is moved (every gap drawn faintly,
 *      the column grid of every section) no gap chip and no column strip covers a drawn block.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-06-gaps/;
 * set GAPS_VIDEO=<dir> to also record a clip of the sweep.
 */
const { chromium } = require('playwright');
const { join } = require('node:path');
const { mkdirSync } = require('node:fs');
const { startEditor, stepper, expect, settled, useShots, laidOut, tools } = require('./editor-server.cjs');

const SHOTS = join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-06-gaps');
useShots('builder-06-gaps');

const shot = (page, name) => page.screenshot({ path: join(SHOTS, name), animations: 'disabled', caret: 'hide' });

async function setWidth(page, w) {
  await page.getByTestId('width-input').fill(String(w));
  await page.getByTestId('width-input').press('Enter');
  await settled(page);
}

async function stepSweep(page) {
  await page.evaluate(() => {
    window.__most = { chips: 0, labels: 0 };
    const look = () => {
      const chips = document.querySelectorAll('[data-testid=gap-chip], [data-testid=gap-hover][data-shown="1"]').length;
      window.__most.chips = Math.max(window.__most.chips, chips);
      window.__most.labels = Math.max(window.__most.labels, document.querySelectorAll('[data-testid=gap-label]').length);
    };
    window.__look = new MutationObserver(look);
    window.__look.observe(document.body, { subtree: true, childList: true, attributes: true });
  });
  const box = await page.getByTestId('canvas-stage').boundingBox();
  let moves = 0;
  const bottom = Math.min(box.y + box.height, 980);
  for (let y = box.y + 20; y < bottom; y += 90) {
    for (let x = box.x; x < box.x + box.width; x += 30, moves++) {
      await page.mouse.move(x, y);
      await page.waitForTimeout(16);
    }
  }
  for (let x = box.x + 10; x < box.x + box.width; x += 160) {
    for (let y = box.y; y < bottom; y += 30, moves++) {
      await page.mouse.move(x, y);
      await page.waitForTimeout(16);
    }
  }
  const most = await page.evaluate(() => { window.__look.disconnect(); return window.__most; });
  expect(most.chips <= 1, `${most.chips} gap chips drawn at once during the sweep`);
  expect(most.labels === 0, `${most.labels} gap labels drawn during the sweep`);
  return `${moves} pointer moves; at most ${most.chips} gap outline, ${most.labels} labels`;
}

/** Pairs of `selector` elements and drawn blocks that share at least 1 px both ways, in screen pixels. */
const overlaps = (page, selector) => page.evaluate((sel) => {
  const boxes = [...document.querySelectorAll('[data-testid=page] .lp-box')].map((el) => ({ id: el.dataset.block, r: el.getBoundingClientRect() }));
  const out = [];
  let n = 0;
  for (const el of document.querySelectorAll(sel)) {
    const g = el.getBoundingClientRect();
    if (g.width < 0.5 || g.height < 0.5) continue;
    n++;
    for (const b of boxes) {
      const w = Math.min(g.right, b.r.right) - Math.max(g.left, b.r.left);
      const h = Math.min(g.bottom, b.r.bottom) - Math.max(g.top, b.r.top);
      if (w >= 1 && h >= 1) out.push(`${el.dataset.key ?? el.className} over ${b.id} (${Math.round(w)}x${Math.round(h)})`);
    }
  }
  return { n, out };
}, selector);

async function lift(page) {
  const blocks = page.locator('[data-testid=page] .lp-box');
  const b = await blocks.nth(Math.min(3, (await blocks.count()) - 1)).boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + Math.min(b.height / 2, 20));
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 24, b.y + Math.min(b.height / 2, 20) + 40, { steps: 6 });
  await page.getByTestId('target-map').waitFor({ timeout: 5_000 });
}

async function stepOverlaps(page) {
  await tools(page);
  await page.getByTestId('website-page').click();
  if (await page.getByTestId('tools-menu').isVisible()) await page.getByTestId('tools').click();
  await laidOut(page, 12);
  const seen = [];
  for (const w of [390, 820, 1440]) {
    await setWidth(page, w);
    for (const zoom of ['fit', 'out']) {
      if (zoom === 'out') await page.getByTestId('zoom-out').click();
      await page.mouse.move(2, 2);
      const hits = await overlaps(page, '[data-testid=gap-hit]');
      expect(hits.out.length === 0, `at ${w} px (${zoom}) hit zones cover blocks: ${hits.out.slice(0, 4).join('; ')}`);
      await lift(page);
      const chips = await overlaps(page, '[data-testid=gap-chip]');
      const cols = await overlaps(page, '[data-testid=band-col]');
      expect(chips.n > 0 && cols.n > 0, `at ${w} px nothing drawn while moving (${chips.n} chips, ${cols.n} column strips)`);
      expect(chips.out.length === 0, `at ${w} px (${zoom}) gap chips cover blocks: ${chips.out.slice(0, 4).join('; ')}`);
      expect(cols.out.length === 0, `at ${w} px (${zoom}) column strips cover blocks: ${cols.out.slice(0, 4).join('; ')}`);
      if (zoom === 'fit') await shot(page, `moving-${w}.png`);
      await page.keyboard.press('Escape');
      await page.mouse.up();
      await settled(page);
      seen.push(`${w}/${zoom}: ${hits.n} hit zones, ${chips.n} chips, ${cols.n} column strips`);
    }
    await page.getByTestId('zoom').click();
  }
  return `no overlap; ${seen.join('; ')}`;
}

async function main() {
  const { results, step } = stepper();
  mkdirSync(SHOTS, { recursive: true });
  const editor = await startEditor();
  const browser = await chromium.launch();
  try {
    const viewport = { width: 1440, height: 1000 };
    const video = process.env.GAPS_VIDEO ? { dir: process.env.GAPS_VIDEO, size: viewport } : undefined;
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, recordVideo: video });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    page.on('dialog', (d) => d.accept());
    await page.goto(`${editor.url}?w=1315&all=1`, { waitUntil: 'load' });
    await laidOut(page, 13);
    await step('a pointer sweep lights at most one gap and no label', () => stepSweep(page));
    await step('no gap, hit zone or column strip covers a block', () => stepOverlaps(page));
    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.join('\n'));
    });
    await context.close();
  } finally {
    await browser.close();
    editor.stop();
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exit(1); });
