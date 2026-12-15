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
 *   3. A selected block's chrome (outline, tab, "+" and resize handles) never touches a gap part, at 390, 820 and 1440 px,
 *      and the pointer resting on its bottom handles lights no gap.
 *   4. The resize cursor shows only over a gap's handle: the gap body keeps the default cursor, a press on it drags
 *      nothing, and a click selects the gap.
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

const GAP_PARTS = '[data-testid=gap-hit], [data-testid=gap-hover], [data-testid=gap-chip], [data-testid=gap-handle]';
const CHROME_PARTS = '[data-testid=selection] .chrome-outline, [data-testid=selection] .chrome-tab, [data-testid=selection] .plus, [data-testid=selection] [role=separator]';

/** Pairs of a gap part (hit zone, outline, chip, handle, badge) and a selection chrome part that share at least 1 px both ways. */
const chromeOverlaps = (page) => page.evaluate(({ gaps, chrome }) => {
  const parts = [...document.querySelectorAll(chrome)].map((el) => ({ name: el.dataset.testid ?? el.className, r: el.getBoundingClientRect() }));
  const out = [];
  let n = 0;
  for (const el of document.querySelectorAll(gaps)) {
    const g = el.getBoundingClientRect();
    if (g.width < 0.5 || g.height < 0.5) continue;
    n++;
    for (const c of parts) {
      const w = Math.min(g.right, c.r.right) - Math.max(g.left, c.r.left);
      const h = Math.min(g.bottom, c.r.bottom) - Math.max(g.top, c.r.top);
      if (w >= 1 && h >= 1) out.push(`${el.dataset.testid} ${el.dataset.key ?? ''} under ${c.name} (${Math.round(w)}x${Math.round(h)})`);
    }
  }
  return { n, chrome: parts.length, out };
}, { gaps: GAP_PARTS, chrome: CHROME_PARTS });

/** The ids of a heading, a picture, a text block and one block of a pair side by side, as drawn now. */
const chromeSubjects = (page) => page.evaluate(() => {
  const boxes = [...document.querySelectorAll('[data-testid=page] .lp-box')].filter((el) => document.querySelector(`[data-testid=outline-item][data-block-id="${el.dataset.block}"]`));
  const first = (kind) => boxes.find((el) => el.dataset.kind === kind)?.dataset.block;
  const r = (el) => el.getBoundingClientRect();
  const pair = boxes.find((a) => boxes.some((b) => b !== a && Math.abs(r(b).top - r(a).top) < 1 && r(b).left > r(a).right));
  return { heading: first('heading'), image: first('image'), text: first('text'), beside: pair?.dataset.block };
});

/** The selected block's chrome stays clear of every gap part, at rest and with the pointer resting on each bottom handle. */
async function checkChrome(page, label) {
  const problems = [];
  const rest = await chromeOverlaps(page);
  if (rest.chrome === 0) problems.push(`${label}: no chrome drawn`);
  problems.push(...rest.out.map((o) => `${label} at rest: ${o}`));
  for (const handle of ['resize-left', 'resize-corner', 'plus-bottom']) {
    const target = page.locator(handle === 'plus-bottom' ? '[data-testid=selection] .plus-bottom' : `[data-testid=selection] [data-testid=${handle}]`);
    if (!(await target.count())) continue;
    const b = await target.first().boundingBox({ timeout: 2_000 }).catch(() => null);
    if (!b) continue;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(320);
    const lit = await page.locator('[data-testid=gap-hover][data-shown="1"]').count();
    if (lit) problems.push(`${label}: pointer on ${handle} lights a gap`);
    problems.push(...(await chromeOverlaps(page)).out.map((o) => `${label} on ${handle}: ${o}`));
  }
  return { problems, parts: rest.n };
}

async function stepChrome(page) {
  const seen = [];
  const problems = [];
  for (const w of [390, 820, 1440]) {
    await setWidth(page, w);
    const subjects = await chromeSubjects(page);
    for (const [kind, id] of Object.entries(subjects)) {
      if (!id) { seen.push(`${w}/${kind}: none drawn`); continue; }
      await page.locator(`[data-testid=outline-item][data-block-id="${id}"]`).click();
      await page.locator('[data-testid=selection]').waitFor();
      await page.locator(`[data-testid=page] .lp-box[data-block="${id}"]`).scrollIntoViewIfNeeded();
      await page.waitForTimeout(150);
      const out = await checkChrome(page, `${w} px ${kind}`);
      problems.push(...out.problems);
      if (w === 1440 && (kind === 'heading' || kind === 'image')) {
        const b = await page.locator('[data-testid=selection]').boundingBox({ timeout: 2_000 });
        // The pointer just under the selection's bottom edge, between its handles, where the user saw the gap light up.
        await page.mouse.move(b.x + b.width / 4, b.y + b.height + 3);
        await page.waitForTimeout(320);
        const lit = await page.locator('[data-testid=gap-hover][data-shown="1"]').count();
        if (lit) problems.push(`1440 px ${kind}: the pointer just under the selection lights a gap`);
        await page.screenshot({ path: join(SHOTS, `chrome-${kind}.png`), animations: 'disabled', caret: 'hide', clip: { x: Math.max(0, b.x - 60), y: Math.max(0, b.y - 60), width: Math.min(b.width + 120, 1300), height: Math.min(b.height + 160, 600) } });
      }
      seen.push(`${w}/${kind}: ${out.parts} gap parts`);
    }
    await page.keyboard.press('Escape');
  }
  expect(problems.length === 0, `${problems.length} overlaps of gaps and chrome: ${problems.slice(0, 6).join('; ')}`);
  return `no overlap; ${seen.join('; ')}`;
}

const cursorAt = (page, at) => page.evaluate(({ x, y }) => {
  const el = document.elementFromPoint(x, y);
  return el ? `${el.dataset.testid ?? el.className}: ${getComputedStyle(el).cursor}` : 'nothing';
}, at);

/** Rests on a gap's body, away from its centre; returns the body point and the handle's centre once it shows. */
async function restOn(page, role) {
  const hit = page.locator(`[data-testid=gap-hit][data-role=${role}]`).first();
  const b = await hit.boundingBox({ timeout: 2_000 });
  const along = b.width > b.height;
  const body = along ? { x: b.x + b.width * 0.15, y: b.y + b.height / 2 } : { x: b.x + b.width / 2, y: b.y + Math.min(b.height * 0.15, 60) };
  await page.mouse.move(body.x, body.y);
  const handle = page.locator(`[data-testid=gap-handle][data-key="${await hit.getAttribute('data-key')}"]`);
  await handle.waitFor({ timeout: 2_000 });
  const h = await handle.boundingBox();
  return { body, handle: { x: h.x + h.width / 2, y: h.y + h.height / 2 } };
}

/** The resize cursor only shows on a gap's handle; a press on the gap's body drags nothing and a click selects it. */
async function stepCursor(page) {
  await setWidth(page, 1315);
  await page.keyboard.press('Escape');
  const row = await restOn(page, 'rowGap');
  const body = await cursorAt(page, row.body);
  expect(/^gap-hit: default$/.test(body), `gap body: ${body}`);
  const grip = await cursorAt(page, row.handle);
  expect(/^gap-handle: ns-resize$/.test(grip), `row gap handle: ${grip}`);
  await page.mouse.move(row.handle.x, row.handle.y);
  await page.waitForTimeout(200);
  await shot(page, 'hover-handle.png');
  const block = await page.locator('[data-testid=page] .lp-box').nth(1).boundingBox();
  const over = await cursorAt(page, { x: block.x + block.width / 2, y: block.y + block.height / 2 });
  expect(!/resize/.test(over), `over a block: ${over}`);
  const before = await page.getByTestId('page').innerHTML();
  await page.mouse.move(row.body.x, row.body.y);
  await page.mouse.down();
  await page.mouse.move(row.body.x, row.body.y + 30, { steps: 6 });
  const labels = await page.locator('[data-testid=gap-label]').count();
  expect(labels === 0, 'a press on the gap body started a drag');
  await page.mouse.move(row.body.x, row.body.y, { steps: 3 });
  await page.mouse.up();
  await settled(page);
  expect(await page.locator('[data-testid=gap-hit].selected').count() === 1, 'a click on the gap body did not select it');
  await page.keyboard.press('Escape');
  await settled(page);
  expect((await page.getByTestId('page').innerHTML()) === before, 'a press on the gap body changed the page');
  const gutter = await restOn(page, 'gutter');
  const side = await cursorAt(page, gutter.handle);
  expect(/^gap-handle: ew-resize$/.test(side), `gutter handle: ${side}`);
  return `body "${body}", handles "${grip}" and "${side}", block "${over}"; a body press selects and drags nothing`;
}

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
    await page.goto(`${editor.url}?sample=engine&w=1315&all=1`, { waitUntil: 'load' });
    await laidOut(page, 13);
    await step('a pointer sweep lights at most one gap and no label', () => stepSweep(page));
    await step('no gap outline, chip, hit zone or handle touches a selected block\'s chrome', () => stepChrome(page));
    await step('the resize cursor shows only on a gap handle', () => stepCursor(page));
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
