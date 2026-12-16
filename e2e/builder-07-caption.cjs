/**
 * An optional caption under a picture (R40, SPEC 2.2 and 5.1, docs/editor/captions.md). On the starter Home:
 *   1. "Add caption" on the selected picture opens a caption for typing; the words are drawn under the picture,
 *      inside the image box, in the model's lines, at 1440 and 390 px, with 0 verifier violations and the theme's
 *      contrast rules met.
 *   2. Undo takes the caption away in one step and gives back the page's exact boxes; redo brings it back.
 *   3. The caption is kept across a reload, and the Block tab shows it.
 *   4. Preview and Download draw it as a figure's figcaption under the picture.
 *   5. Over-limit words are kept and flagged, and the page still verifies; clearing the words removes the caption.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-caption/.
 */
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { startEditor, stepper, expect, settled, shoot, useShots, verifyNow, selectBlock, panelTab } = require('./editor-server.cjs');
const { loadThemes, checkPage } = require('./theme-check/check.cjs');

useShots('builder-07-caption');
const ID = 'home-cup';
const WORDS = 'Our house blend, poured at the Mill Lane counter on a Tuesday morning';
const CAPTION = `[data-testid=page] .lp-caption[data-caption="${ID}"]`;
const themes = loadThemes();

async function setWidth(page, w) {
  await page.getByTestId('width-input').fill(String(w));
  await page.getByTestId('width-input').press('Enter');
  await settled(page);
  expect((await page.getByTestId('page').getAttribute('data-width')) === String(w), `canvas width is not ${w}`);
}

/** Every drawn box's rect, as one string. */
const rects = (page) => page.locator('[data-testid=page] .lp-box').evaluateAll((els) => els.map((el) => {
  const r = el.getBoundingClientRect();
  return `${el.dataset.block}:${r.left},${r.top},${r.width},${r.height}`;
}).join(' '));

/** The picture and caption of the image, in the document of `root`, and whether its lines fit. */
function figureIn(root, id) {
  return root.evaluate((d) => {
    const pic = document.querySelector(`.lp-box[data-block="${d}"]`);
    const cap = document.querySelector(`.lp-caption[data-caption="${d}"], figure .lp-caption`);
    if (!pic || !cap) return undefined;
    const p = pic.getBoundingClientRect();
    const c = cap.getBoundingClientRect();
    const lines = [...cap.querySelectorAll('.lp-line')];
    return {
      gap: c.top - p.bottom, left: c.left - (pic.classList.contains('lp-bleed') ? c.left : p.left), width: cap.offsetWidth,
      picWidth: pic.offsetWidth, height: cap.offsetHeight, text: lines.map((l) => l.textContent).join(' '),
      inFigure: cap.tagName === 'FIGCAPTION' && cap.parentElement?.tagName === 'FIGURE',
      fits: lines.every((l) => l.scrollWidth <= l.clientWidth), lines: lines.length, lineHeight: parseFloat(getComputedStyle(cap).lineHeight),
    };
  }, id);
}

function checkFigure(f, where) {
  expect(f !== undefined, `${where}: no caption`);
  expect(f.inFigure, `${where}: the caption is not a figure's figcaption`);
  expect(Math.abs(f.gap) < 0.5, `${where}: the caption is ${f.gap}px from the picture's bottom`);
  expect(Math.abs(f.left) < 0.5 && f.width <= f.picWidth + 0.5, `${where}: the caption is not within the picture's width`);
  expect(f.fits, `${where}: a caption line is wider than the box`);
  expect(Math.abs(f.height - f.lines * f.lineHeight) < 0.5, `${where}: ${f.lines} lines in ${f.height}px (dead space or clipping)`);
}

async function checked(page, w) {
  await setWidth(page, w);
  await page.locator(CAPTION).waitFor();
  const f = await figureIn(page, ID);
  checkFigure(f, `canvas at ${w}`);
  expect(f.text === WORDS, `caption text: ${f.text}`);
  const verified = await verifyNow(page);
  expect(/Verified: 0 violations/.test(verified), `${w}: ${verified}`);
  await page.keyboard.press('Escape');
  await page.mouse.move(2, 2);
  const r = await checkPage(page, themes);
  expect(r.ok, `theme rules at ${w}: ${r.violations.slice(0, 4).map((v) => `${v.kind} ${v.selector} ${v.detail}`).join('; ')}`);
  return `${w}: ${f.lines} line(s), ${verified}`;
}

async function stepAdd(page, url, before) {
  await page.goto(`${url}/?w=1440`, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  await setWidth(page, 390);
  before.r390 = await rects(page);
  await shoot(page, 'before-390.png');
  await setWidth(page, 1440);
  before.r1440 = await rects(page);
  await shoot(page, 'before-1440.png');
  await selectBlock(page, ID);
  await page.getByTestId('add-caption').click();
  const editor = page.getByTestId('caption-editor');
  await editor.waitFor();
  await editor.pressSequentially(WORDS, { delay: 5 });
  await editor.press('Enter');
  await settled(page);
  const out = [await checked(page, 1440)];
  await shoot(page, 'after-1440.png');
  out.push(await checked(page, 390));
  await shoot(page, 'after-390.png');
  await setWidth(page, 1440);
  return out.join('; ');
}

async function stepUndo(page, before) {
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.getByTestId('undo').click();
  await settled(page);
  expect((await page.locator(CAPTION).count()) === 0, 'undo left the caption');
  expect((await rects(page)) === before.r1440, 'undo did not give back the same boxes at 1440');
  await page.getByTestId('redo').click();
  await settled(page);
  expect((await page.locator(CAPTION).innerText()).replace(/\s+/g, ' ') === WORDS, 'redo did not bring the caption back');
  return 'one undo removes it and the boxes are as before; redo restores it';
}

async function stepReload(page) {
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  await page.locator(CAPTION).waitFor();
  await selectBlock(page, ID);
  await panelTab(page, 'block');
  expect(await page.getByTestId('image-caption-toggle').isChecked(), 'the caption switch is off after reload');
  expect((await page.getByTestId('image-caption').inputValue()) === WORDS, 'the caption field lost its words');
  await page.keyboard.press('Escape');
  return 'kept across reload; the Block tab shows it';
}

async function stepPreview(page) {
  await page.getByTestId('preview').click();
  const frame = page.frameLocator('[data-testid=preview-frame]');
  await frame.locator('figure .lp-caption').first().waitFor({ timeout: 15_000 });
  const handle = await page.locator('[data-testid=preview-frame]').elementHandle();
  const f = await figureIn(await handle.contentFrame(), ID);
  checkFigure(f, 'Preview');
  expect(f.text === WORDS, `Preview caption: ${f.text}`);
  await shoot(page, 'preview-1440.png');
  await page.getByTestId('exit-preview').click();
  await settled(page);
  return `Preview: ${f.lines} line(s) under the picture`;
}

async function stepDownload(page, context) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()]);
  const html = readFileSync(await download.path(), 'utf8');
  const file = await context.newPage();
  const out = [];
  for (const w of [1440, 390]) {
    await file.setViewportSize({ width: w, height: 900 });
    await file.setContent(html, { waitUntil: 'load' });
    await file.locator('figure .lp-caption').first().waitFor();
    const f = await figureIn(file, ID);
    checkFigure(f, `Download at ${w}`);
    expect(f.text === WORDS, `Download caption: ${f.text}`);
    out.push(`${w}: ${f.lines} line(s)`);
  }
  await file.close();
  return `Download ${out.join(', ')}`;
}

async function stepLimit(page) {
  await selectBlock(page, ID);
  await panelTab(page, 'block');
  const field = page.getByTestId('image-caption');
  const long = `${WORDS} `.repeat(4).trim();
  await field.fill(long);
  await settled(page);
  const alert = await page.locator('[role=alert]').allInnerTexts();
  expect(alert.some((t) => /Caption too long/.test(t)), `no warning: ${alert.join(' | ')}`);
  expect((await page.locator(`${CAPTION}.lp-caption-problem`).count()) === 1, 'the canvas does not flag the caption');
  const verified = await verifyNow(page);
  expect(/Verified: 0 violations/.test(verified), verified);
  await page.keyboard.press('Escape');
  await selectBlock(page, ID);
  await panelTab(page, 'block');
  await page.getByTestId('image-caption').fill('');
  await page.getByTestId('image-caption').blur();
  await settled(page);
  expect(!(await page.getByTestId('image-caption-toggle').isChecked()), 'clearing the words left the caption on');
  expect((await page.locator(`[data-testid=page] .lp-caption`).count()) === 0, 'clearing the words left a caption drawn');
  const saved = await page.waitForFunction((id) => !Object.keys(localStorage).filter((k) => k.startsWith('layout-editor:page:'))
    .some((k) => (JSON.parse(localStorage.getItem(k)).blocks ?? []).some((b) => b.id === id && 'caption' in b)), ID, { timeout: 5000 })
    .then(() => true, () => false);
  expect(saved, 'the stored image still has a caption');
  return `${long.length} characters kept and flagged, ${verified}; cleared words remove it`;
}

async function main() {
  const server = await startEditor();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  const { results, step } = stepper();
  const before = {};
  try {
    await step('"Add caption" puts words under the picture at 1440 and 390, 0 violations', () => stepAdd(page, server.url, before));
    await step('undo removes the caption in one step; redo restores it', () => stepUndo(page, before));
    await step('the caption is kept across a reload', () => stepReload(page));
    await step('Preview draws the caption under the picture', () => stepPreview(page));
    await step('Download draws the caption under the picture', () => stepDownload(page, context));
    await step('over-limit words are flagged; clearing the words removes the caption', () => stepLimit(page));
    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.join('\n'));
      return 'none';
    });
  } finally {
    await browser.close();
    await server.stop();
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
