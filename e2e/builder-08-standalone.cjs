/**
 * The standing rules of the POC (R14), checked on the whole editor rather than per feature: it is standalone (every
 * request a session makes stays on the editor's own origin, or is a data:/blob: URL made in the page; no platform,
 * AI or image service is ever called) and every designer decision is deterministic (two fresh browsers give the
 * same site, byte for byte, and the same layout). Checks, on the starter:
 *   1. A session that opens every page, picks every Look, opens Preview at a phone size and downloads the page makes
 *      no request off the editor's origin.
 *   2. Two fresh browsers (separate contexts, empty storage) draw Home with the identical layout at 1440 and 390 px.
 *   3. Their stored sites are the same bytes, apart from the random ids blocks get when made, and their canvases are
 *      the same pixels (the status bar's solve time is a measurement, so it is left out).
 *   4. No page error and no console error.
 * Screenshots go to docs/layout/e2e-screenshots/builder-08-final/.
 */
const { join } = require('node:path');
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, panelTab } = require('./editor-server.cjs');
const { geometry, stable, stored } = require('./live-drag-helpers.cjs');

const SHOTS = join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-08-final');
const LOCAL = /^(data|blob):/;

async function freshPage(browser, url, width, errors) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  await page.goto(`${url}?w=${width}`);
  await settled(page);
  return { context, page };
}

/** Every request the page and its frames make, as URLs. */
function recordRequests(page) {
  const urls = [];
  page.context().on('request', (r) => urls.push(r.url()));
  return urls;
}

async function everyPageAndLook(page) {
  const names = await page.getByTestId('page-item').allInnerTexts();
  for (let i = 0; i < names.length; i++) {
    await page.getByTestId('page-item').nth(i).click();
    await settled(page);
  }
  await page.getByTestId('page-item').first().click();
  await panelTab(page, 'style');
  const looks = page.getByTestId('looks').locator('[role=radio]:not([data-testid=look-custom])');
  const count = await looks.count();
  for (let i = 0; i < count; i++) {
    await looks.nth(i).click();
    await settled(page);
  }
  await looks.first().click();
  await settled(page);
  return `${names.length} pages, ${count} Looks`;
}

async function previewAndDownload(page) {
  await page.getByTestId('preview').click();
  const frame = page.frameLocator('[data-testid=preview-frame]');
  await frame.locator('#page .lp-box').first().waitFor({ timeout: 60_000 });
  await page.getByTestId('preview-device-phone').click().catch(() => undefined);
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(SHOTS, 'standalone-preview.png'), animations: 'disabled', caret: 'hide' });
  await page.keyboard.press('Escape');
  await page.getByTestId('preview-overlay').waitFor({ state: 'detached', timeout: 5_000 });
  await settled(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()]);
  return download.suggestedFilename();
}

async function stepStandalone(browser, url, errors) {
  const { context, page } = await freshPage(browser, url, 1440, errors);
  const urls = recordRequests(page);
  try {
    const walked = await everyPageAndLook(page);
    const file = await previewAndDownload(page);
    const origin = new URL(url).origin;
    const off = [...new Set(urls.filter((u) => !LOCAL.test(u) && new URL(u).origin !== origin))];
    expect(off.length === 0, `requests off the editor's origin: ${off.slice(0, 5).join(', ')}`);
    return `${walked}, Preview and ${file}: ${urls.length} requests, all on ${origin}`;
  } finally {
    await context.close();
  }
}

/** Block ids are random when made; everything else in storage is decided by the rules. */
const withoutIds = (text, ids) => ids.reduce((t, id, i) => t.split(id).join(`#${i}`), text);

async function drawn(browser, url, width, errors) {
  const { context, page } = await freshPage(browser, url, width, errors);
  try {
    const layout = await stable(page);
    const ids = await page.locator('[data-testid=page] .lp-box').evaluateAll((els) => els.map((el) => el.dataset.block).filter((id) => /^[a-z0-9]{12,}$/.test(id)));
    return { layout, store: withoutIds(await stored(page), ids), page: await page.getByTestId('canvas').screenshot({ animations: 'disabled', caret: 'hide' }) };
  } finally {
    await context.close();
  }
}

async function stepSame(browser, url, width, errors) {
  const a = await drawn(browser, url, width, errors);
  const b = await drawn(browser, url, width, errors);
  expect(a.layout.length > 0 && a.layout === b.layout, `two fresh browsers draw Home differently at ${width}`);
  expect(a.store === b.store, `two fresh browsers store different sites at ${width}`);
  expect(Buffer.compare(a.page, b.page) === 0, `two fresh browsers' canvas screenshots differ at ${width}`);
  return `${a.layout.split('\n').length} boxes identical, stored site identical, canvas screenshots identical`;
}

async function main() {
  const server = await startEditor();
  const browser = await chromium.launch();
  const errors = [];
  const { results, step } = stepper();
  try {
    await step('standalone: no request leaves the editor origin', () => stepStandalone(browser, server.url, errors));
    for (const w of [1440, 390]) await step(`deterministic at ${w}: two fresh browsers give the same site`, () => stepSame(browser, server.url, w, errors));
    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.join('\n'));
      return 'clean';
    });
  } finally {
    await browser.close();
    await server.stop();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length === 0 ? `builder-08-standalone: all ${results.length} steps passed` : `builder-08-standalone: ${failed.length} of ${results.length} steps failed`);
  process.exitCode = failed.length === 0 ? 0 : 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
