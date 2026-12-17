/**
 * Preview is a visitor's site (R28) at a device's size (R29); docs/editor/preview.md. Checks, on the starter:
 *   1. In Preview at Fit window: the menu goes to Shop, the product opens (by keyboard), a grind is picked (by
 *      keyboard), Add to bag puts it in the bag (count 1, its grind listed), Check out goes to Thank you, Back
 *      returns, the Contact form takes typing (choosing Order shows the order number) and Send goes to Thank you, and Escape leaves Preview on the page it
 *      started from. Recorded as a clip.
 *   2. Every device preset frames the site at its width: the page inside lays out at exactly that width, nothing is
 *      wider than the frame, the page verifies with 0 violations (the verifier's CLI on the frame's own page data),
 *      and the frame is scaled to fit with the zoom shown. Rotate turns phones and tablets, and only them. Every other
 *      page of the site, as Preview carries it, also verifies with 0 violations.
 *   3. The same flow at Phone size; the device stays chosen through page changes and the bag.
 * No page error and no console error is allowed. Screenshots and the clip go to
 * docs/layout/e2e-screenshots/builder-07-preview/ (and SESSION_FILES, when set).
 */
const { chromium } = require('playwright');
const { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { startEditor, stepper, expect, settled, shoot, useShots } = require('./editor-server.cjs');
const { verifyCli } = require('./layout/harness.cjs');

useShots('builder-07-preview');
const SHOTS = join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-07-preview');
const DEVICES = { phone: [390, 844], 'large-phone': [430, 932], tablet: [820, 1180], laptop: [1440, 900], desktop: [1920, 1080] };
const ROTATES = ['phone', 'large-phone', 'tablet'];
const VIEWPORT = { width: 1280, height: 800 };

const frameOf = (page) => page.frameLocator('[data-testid=preview-frame]');
const pressed = async (locator) => (await locator.getAttribute('aria-pressed')) === 'true';

async function openPreview(page) {
  await page.getByTestId('preview').click();
  await frameOf(page).locator('#page .lp-box').first().waitFor({ timeout: 60_000 });
  await shown(page, 'Home');
}

/** Waits until Preview's bar names `title` as the page in the frame. */
async function shown(page, title) {
  await page.waitForFunction((t) => document.querySelector('[data-testid=preview-page]')?.textContent === t, title, { timeout: 10_000 })
    .catch(async () => { throw new Error(`expected "${title}", the bar says "${await page.getByTestId('preview-page').innerText()}"`); });
}

async function chooseDevice(page, id, width) {
  await page.getByTestId(`preview-device-${id}`).click();
  await frameOf(page).locator(`#page[data-width="${width}"]`).waitFor({ timeout: 10_000 });
}

async function shopAndBuy(page, video) {
  const frame = frameOf(page);
  await frame.locator('[data-block=site-top] a', { hasText: /^Shop$/ }).click();
  await shown(page, 'Shop');
  await frame.locator('[data-block=shop-ridge] a').focus();
  await page.keyboard.press('Enter');
  await shown(page, 'Ridge single origin');
  const grind = frame.locator('[data-block=ridge-grinds] button').nth(2);
  await grind.focus();
  await page.keyboard.press('Space');
  expect(await pressed(grind), 'the grind was not picked');
  expect(!(await pressed(frame.locator('[data-block=ridge-grinds] button').first())), 'two grinds are picked');
  if (video) await page.waitForTimeout(500);
  await frame.locator('[data-block=ridge-buy] button', { hasText: 'Add to bag' }).click();
  const drawer = frame.locator('.lp-drawer');
  await drawer.waitFor();
  const bag = (await frame.locator('.lp-bag').innerText()).trim();
  expect(bag === 'Bag (1)', `bag: ${bag}`);
  const listed = await drawer.innerText();
  expect(/Ridge single origin/.test(listed) && /Espresso grind/.test(listed) && /Total \$18/.test(listed), `drawer: ${listed}`);
  return frame;
}

async function checkoutAndContact(page, frame, video) {
  await frame.getByRole('button', { name: 'Check out' }).click();
  await shown(page, 'Thank you');
  expect(!(await frame.locator('.lp-bag').isVisible()), 'the bag still shows after checking out');
  await page.getByTestId('preview-back').click();
  await shown(page, 'Ridge single origin');
  await frame.locator('[data-block=site-top] a', { hasText: 'Contact' }).click();
  await shown(page, 'Contact');
  const form = frame.locator('[data-block=contact-form]');
  const typeInto = async (label, value) => {
    const field = form.getByLabel(label, { exact: true });
    await field.click();
    await page.keyboard.type(value, { delay: video ? 20 : 0 });
    expect((await field.inputValue()) === value, `${label} did not take typing`);
  };
  await typeInto('Name', 'Ada Visitor');
  await typeInto('Email', 'ada@example.com');
  await form.getByLabel("What's it about?: Order", { exact: true }).check();
  await typeInto('Order number', 'F-1042');
  await typeInto('Message', 'Is the Ridge good as espresso?');
  await frame.locator('[data-block=contact-form] button', { hasText: 'Send' }).click();
  await shown(page, 'Thank you');
}

/** The R28 flow; with `device`, at that device's size, which must stay chosen throughout. */
async function flow(page, device, shotDrawer, video = false) {
  const start = await page.getByTestId('page-title').inputValue();
  await openPreview(page);
  if (device) await chooseDevice(page, device, DEVICES[device][0]);
  const frame = await shopAndBuy(page, video);
  if (shotDrawer) await shoot(page, shotDrawer);
  if (video) await page.waitForTimeout(800);
  await checkoutAndContact(page, frame, video);
  if (device) {
    expect(await pressed(page.getByTestId(`preview-device-${device}`)), `${device} is no longer chosen`);
    const w = await frame.locator('#page').getAttribute('data-width');
    expect(w === String(DEVICES[device][0]), `width after the flow: ${w}`);
  }
  if (video) await page.waitForTimeout(600);
  await page.keyboard.press('Escape');
  await page.getByTestId('preview-overlay').waitFor({ state: 'detached', timeout: 5_000 });
  const back = await page.getByTestId('page-title').inputValue();
  expect(back === start, `left Preview on "${back}", not "${start}"`);
  return `Shop → Ridge → Espresso grind → bag (1) → Thank you → Back → Contact sent → Thank you; Escape → ${back}`;
}

/** The page JSON and layout the frame shows; the verifier's CLI checks them. */
function verifyPage(data, dir, name, width) {
  const { heuristic, variant, density, spacing, fonts, blocks, layout } = data;
  const page = { format: 'layout-page/1', heuristic, ...(variant ? { variant } : {}), ...(density ? { density } : {}), ...(spacing ? { spacing } : {}), ...(fonts ? { fonts } : {}), blocks };
  const pagePath = join(dir, `${name}.page.json`);
  const layoutPath = join(dir, `${name}.layout.json`);
  writeFileSync(pagePath, JSON.stringify(page));
  writeFileSync(layoutPath, JSON.stringify(layout));
  const run = verifyCli([pagePath, layoutPath, '--json']);
  const report = JSON.parse(run.out);
  const at = width === undefined ? report.violations : report.violations.filter((v) => v.from <= width && width <= v.to);
  expect(report.violations.length === 0 && at.length === 0, `${name}: ${report.violations.length} violations, ${at.length} at ${width}: ${JSON.stringify(report.violations.slice(0, 2))}`);
}

async function checkFrame(page, dir, label, width, height) {
  const frame = frameOf(page);
  await frame.locator(`#page[data-width="${width}"]`).waitFor({ timeout: 10_000 });
  const el = page.getByTestId('preview-frame');
  const size = await el.evaluate((f) => [f.clientWidth, f.clientHeight]);
  expect(size[0] === width && size[1] === height, `${label}: frame ${size.join('×')}`);
  const fits = await frame.locator('html').evaluate(() => {
    const w = document.documentElement.clientWidth;
    const wide = [...document.querySelectorAll('.lp-box')].filter((b) => b.getBoundingClientRect().right > w + 0.5).length;
    return { w, wide, scroll: document.documentElement.scrollWidth };
  });
  expect(fits.w === width && fits.wide === 0 && fits.scroll <= width, `${label}: ${JSON.stringify(fits)}`);
  const box = await el.boundingBox();
  const zoom = Number((await page.getByTestId('preview-zoom').innerText()).replace('%', ''));
  expect(box && Math.abs(box.width - width * zoom / 100) <= width / 100 + 1 && box.width <= VIEWPORT.width, `${label}: drawn ${box?.width} at ${zoom}%`);
  const data = JSON.parse(await frame.locator('#page-data').evaluate((s) => s.textContent));
  verifyPage(data, dir, `${label}`, width);
  return `${label} ${width}×${height} at ${zoom}%`;
}

async function stepDevices(page) {
  const dir = mkdtempSync(join(tmpdir(), 'builder-07-preview-'));
  await openPreview(page);
  const out = [];
  for (const [id, [w, h]] of Object.entries(DEVICES)) {
    await page.getByTestId(`preview-device-${id}`).click();
    out.push(await checkFrame(page, dir, id, w, h));
    const rotate = page.getByTestId('preview-rotate');
    expect((await rotate.isEnabled()) === ROTATES.includes(id), `${id}: rotate enabled is ${await rotate.isEnabled()}`);
    if (['phone', 'tablet', 'desktop'].includes(id)) await shoot(page, `device-${id}.png`);
    if (!ROTATES.includes(id)) continue;
    await rotate.click();
    expect(await pressed(rotate), `${id}: rotate not shown as on`);
    out.push(await checkFrame(page, dir, `${id}-landscape`, h, w));
    if (id === 'phone') await shoot(page, 'device-phone-landscape.png');
    await rotate.click();
    await checkFrame(page, dir, id, w, h);
  }
  await page.getByTestId('preview-device-fit').click();
  const site = JSON.parse(await frameOf(page).locator('#site-data').evaluate((s) => s.textContent));
  for (const data of site.pages) verifyPage(data, dir, data.live.id);
  await page.getByTestId('exit-preview').click();
  return `${out.join('; ')}; ${site.pages.length} other pages verify`;
}

function saveCopies(files) {
  const extra = process.env.SESSION_FILES;
  if (!extra) return;
  mkdirSync(extra, { recursive: true });
  for (const name of files) copyFileSync(join(SHOTS, name), join(extra, name));
}

async function recordFlow(browser, url, errors) {
  const dir = mkdtempSync(join(tmpdir(), 'builder-07-preview-video-'));
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, recordVideo: { dir, size: VIEWPORT } });
  const page = await context.newPage();
  watch(page, errors);
  await page.goto(`${url}/?w=1440`, { waitUntil: 'load' });
  await settled(page);
  const detail = await flow(page, undefined, 'cart-drawer.png', true);
  const video = page.video();
  await context.close();
  mkdirSync(SHOTS, { recursive: true });
  await video.saveAs(join(SHOTS, 'preview-flow.webm'));
  return detail;
}

function watch(page, errors) {
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
}

async function main() {
  const server = await startEditor();
  const browser = await chromium.launch();
  const errors = [];
  const { results, step } = stepper();
  try {
    await step('the flow at Fit window: menu, product, grind, bag, checkout, Back, contact form, Escape (recorded)', () => recordFlow(browser, server.url, errors));
    const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
    const page = await context.newPage();
    watch(page, errors);
    await page.goto(`${server.url}/?w=1440`, { waitUntil: 'load' });
    await settled(page);
    await step('every device preset frames the site at its width with 0 violations; rotate turns phones and tablets', () => stepDevices(page));
    await step('the flow at Phone size, the device kept throughout', () => flow(page, 'phone'));
    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.join('\n'));
    });
    await context.close();
    saveCopies(['preview-flow.webm', 'cart-drawer.png', 'device-phone.png', 'device-phone-landscape.png', 'device-tablet.png', 'device-desktop.png']);
  } finally {
    await browser.close();
    await server.stop();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length === 0 ? `builder-07-preview: all ${results.length} steps passed` : `builder-07-preview: ${failed.length} of ${results.length} steps failed`);
  process.exitCode = failed.length === 0 ? 0 : 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
