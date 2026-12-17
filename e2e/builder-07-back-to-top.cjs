/**
 * The site's "Back to top" button (R47, docs/editor/site.md, model/backToTop.ts). On the starter site:
 *   1. The Style tab's "Back to top" turns it on (a round icon button, bottom right): the canvas marks where it will
 *      sit, the page still verifies with 0 violations and meets the theme rules, and the site stores the setting.
 *   2. In Preview the button is hidden at the top, shows once the page is scrolled past one screen, and pressing it
 *      (by keyboard) scrolls back to the top and moves focus to the top of the page.
 *   3. Download at 1440, 820 and 390: hidden at the top; at every scroll position past one screen it is in the
 *      bottom right corner one page margin in, its label and its edge meet the contrast rules over the section
 *      under it, and at the bottom it is above the footer.
 *   4. The left corner and the icon-and-"Top" choice work, on the canvas and in Download.
 *   5. Each change is one undo step; the setting is kept across a reload.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-back-to-top/.
 */
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { startEditor, stepper, expect, settled, shoot, useShots, verifyNow, panelTab } = require('./editor-server.cjs');
const { loadThemes, checkPage } = require('./theme-check/check.cjs');
const { buttonState } = require('./back-to-top-probe.cjs');

useShots('builder-07-back-to-top');
const themes = loadThemes();
const MARKER = '[data-testid=back-to-top-marker]';

const storedSite = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('layout-editor:site') ?? 'null'));

async function waitStored(page, test, what) {
  const ok = await page.waitForFunction(test, undefined, { timeout: 5000 }).then(() => true, () => false);
  expect(ok, `the site did not store ${what}: ${JSON.stringify((await storedSite(page))?.backToTop)}`);
}

async function choose(page, value) {
  await panelTab(page, 'style');
  await page.getByTestId('site-back-to-top').selectOption(value);
  await settled(page);
}

async function stepOn(page, url) {
  await page.goto(`${url}/?w=1440`, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  expect((await page.locator(MARKER).count()) === 0, 'a marker is drawn while the setting is off');
  await shoot(page, 'before-1440.png');
  await choose(page, 'icon');
  const marker = page.locator(MARKER);
  await marker.waitFor();
  const m = await marker.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const p = document.querySelector('[data-testid=canvas]').getBoundingClientRect();
    const pg = document.querySelector('[data-testid=page]').getBoundingClientRect();
    return { corner: el.dataset.corner, right: pg.right - r.right, inView: r.bottom <= p.bottom && r.top >= p.top, round: Math.abs(r.width - r.height) < 0.5 };
  });
  expect(m.corner === 'right' && m.right > 0 && m.inView && m.round, `marker: ${JSON.stringify(m)}`);
  await waitStored(page, () => JSON.parse(localStorage.getItem('layout-editor:site') ?? '{}').backToTop?.style === 'icon', 'the icon button');
  const verified = await verifyNow(page);
  expect(/Verified: 0 violations/.test(verified), verified);
  await page.keyboard.press('Escape');
  const r = await checkPage(page, themes);
  expect(r.ok, `theme rules: ${r.violations.slice(0, 4).map((v) => `${v.kind} ${v.selector} ${v.detail}`).join('; ')}`);
  await shoot(page, 'after-1440.png');
  return `marker bottom right, round; ${verified}`;
}

async function stepPreview(page) {
  await page.getByTestId('preview').click();
  const handle = await page.locator('[data-testid=preview-frame]').elementHandle();
  const frame = await handle.contentFrame();
  await frame.locator('#page .lp-box').first().waitFor({ timeout: 15_000 });
  await frame.locator('button.lp-top').waitFor({ state: 'attached' });
  const top = await buttonState(frame, themes);
  expect(top.hidden, `shown at the top: ${JSON.stringify(top)}`);
  const height = await frame.evaluate(() => window.innerHeight);
  await frame.evaluate((h) => window.scrollTo(0, h + 40), height);
  await frame.locator('button.lp-top.lp-top-shown').waitFor();
  await page.waitForTimeout(300);
  const down = await buttonState(frame, themes);
  expect(!down.hidden && down.opacity === 1 && down.label === 'Back to top', `after one screen: ${JSON.stringify(down)}`);
  await shoot(page, 'preview-1440.png');
  await frame.locator('button.lp-top').focus();
  await frame.locator('button.lp-top').press('Enter');
  const back = await frame.waitForFunction(() => window.scrollY === 0, undefined, { timeout: 5000 }).then(() => true, () => false);
  const focus = await frame.evaluate(() => ({ id: document.activeElement?.id, cls: document.activeElement?.className ?? '', top: document.activeElement?.getBoundingClientRect().top }));
  expect(back, 'pressing the button did not scroll to the top');
  expect((focus.id === 'page' || /lc-brand/.test(focus.cls)) && focus.top < height, `focus after pressing: ${JSON.stringify(focus)}`);
  await page.waitForTimeout(300);
  expect((await buttonState(frame, themes)).hidden, 'the button stays at the top');
  await page.getByTestId('exit-preview').click();
  await settled(page);
  return `hidden at the top, shown past ${height}px, Enter scrolls to 0 and focuses ${focus.id || focus.cls}`;
}

async function downloaded(page, context) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()]);
  const html = readFileSync(await download.path(), 'utf8');
  const file = await context.newPage();
  return { file, html };
}

/** Scrolls the file from one screen down to its end, checking the button at each stop. */
async function sweep(file, w, corner) {
  await file.setViewportSize({ width: w, height: 900 });
  await file.evaluate(() => window.scrollTo(0, 0));
  await file.waitForTimeout(300);
  expect((await buttonState(file, themes)).hidden, `${w}: shown at the top`);
  const { max, h } = await file.evaluate(() => ({ max: document.documentElement.scrollHeight - window.innerHeight, h: window.innerHeight }));
  expect(max > h, `${w}: the page is shorter than two screens (${max + h}px)`);
  const tones = new Set();
  for (let y = h + 1; ; y = Math.min(max, y + Math.round(h / 3))) {
    await file.evaluate((at) => window.scrollTo(0, at), y);
    await file.waitForTimeout(260);
    const s = await buttonState(file, themes);
    const where = `${w} at ${y}`;
    expect(!s.hidden && s.opacity === 1, `${where}: not shown`);
    expect(Math.abs(s.side[corner] - s.margin) < 0.5 && s.bottom >= s.margin - 0.5, `${where}: not ${s.margin}px in from the ${corner} corner (${JSON.stringify(s.side)}, bottom ${s.bottom})`);
    expect(s.labelContrast >= 4.5, `${where}: label contrast ${s.labelContrast}`);
    expect(s.edgeContrast >= 3, `${where}: edge contrast ${s.edgeContrast} over ${s.tone}`);
    expect(s.footerClear, `${where}: the button covers the footer`);
    s.tones.forEach((t) => tones.add(t));
    if (y >= max) break;
  }
  return `${w}: over ${[...tones].join('/')}`;
}

async function stepDownload(page, context) {
  const { file, html } = await downloaded(page, context);
  await file.setContent(html, { waitUntil: 'load' });
  const out = [];
  for (const w of [1440, 820, 390]) out.push(await sweep(file, w, 'right'));
  await file.setViewportSize({ width: 390, height: 900 });
  await shoot(file, 'download-390-bottom.png');
  await file.close();
  return out.join('; ');
}

async function stepLeft(page, context) {
  await panelTab(page, 'style');
  await page.getByTestId('site-back-to-top-left').check();
  await settled(page);
  expect((await page.locator(MARKER).getAttribute('data-corner')) === 'left', 'the marker is not in the left corner');
  await shoot(page, 'left-1440.png');
  await choose(page, 'label');
  const text = (await page.locator(MARKER).innerText()).trim();
  expect(text === 'Top', `the marker says "${text}"`);
  await waitStored(page, () => JSON.stringify(JSON.parse(localStorage.getItem('layout-editor:site') ?? '{}').backToTop) === '{"style":"label","corner":"left"}', 'the left corner and label');
  const { file, html } = await downloaded(page, context);
  await file.setContent(html, { waitUntil: 'load' });
  const swept = await sweep(file, 390, 'left');
  const s = await buttonState(file, themes);
  expect(s.text === 'Top' && s.label === 'Back to top', `Download button: ${JSON.stringify(s)}`);
  await shoot(file, 'download-390-left-label.png');
  await file.close();
  return `left corner and "Top" on the canvas and in Download (${swept})`;
}

async function stepUndo(page) {
  const corner = () => page.locator(MARKER).getAttribute('data-corner');
  await page.getByTestId('undo').click();
  await settled(page);
  expect((await page.locator(MARKER).innerText()).trim() === '' && (await corner()) === 'left', 'undo did not take back only the label');
  await page.getByTestId('undo').click();
  await settled(page);
  expect((await corner()) === 'right', 'undo did not take back only the corner');
  await page.getByTestId('undo').click();
  await settled(page);
  expect((await page.locator(MARKER).count()) === 0, 'undo did not turn the button off');
  for (let i = 0; i < 3; i++) {
    await page.getByTestId('redo').click();
    await settled(page);
  }
  await waitStored(page, () => JSON.stringify(JSON.parse(localStorage.getItem('layout-editor:site') ?? '{}').backToTop) === '{"style":"label","corner":"left"}', 'the redone setting');
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  await panelTab(page, 'style');
  expect((await page.getByTestId('site-back-to-top').inputValue()) === 'label', 'the setting was lost on reload');
  expect(await page.getByTestId('site-back-to-top-left').isChecked(), 'the corner was lost on reload');
  expect((await corner()) === 'left', 'no marker after reload');
  return 'three undos step back label, corner, on; redo and reload keep it';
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
  try {
    await step('"Back to top" on: the canvas marks it, 0 violations, stored', () => stepOn(page, server.url));
    await step('Preview: hidden at the top, shown past one screen, pressing it goes back to the top', () => stepPreview(page));
    await step('Download at 1440, 820, 390: placed, contrast passes, clear of the footer', () => stepDownload(page, context));
    await step('the left corner and the "Top" label work', () => stepLeft(page, context));
    await step('each change is one undo step; reload keeps the setting', () => stepUndo(page));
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
