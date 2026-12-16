/**
 * The site's logo (R50; docs/editor/site.md "Logo", SPEC 2.5 menu `logo`), on the starter:
 *   1. By default the brand mark is the site name's initial on the theme's mark colour (chosen per band), in the
 *      sidebar, the Site panel and the footer, and its letter reads on its box (4.5:1).
 *   2. "Show the logo in the menu bar" puts the mark before the name, one undo step, 0 violations, no overlap.
 *   3. A wrong file type and a too-big file each say what is wrong and change nothing.
 *   4. A wide PNG is stored drawn down to 256 px, its shape kept, and paints the menu bar, the footer and the sidebar;
 *      the bar's mark is as wide as the logo (SPEC 2.5) and verifies with 0 violations at 1440, 820 and 390 in each
 *      arrangement. An SVG is kept as uploaded, sized by its viewBox.
 *   5. Renaming the site and changing the Look update the initial and its colours.
 *   6. Removing the logo is one undo step, and a reload keeps the site as stored.
 *   7. Preview and Download draw the logo and use it as the page's icon.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-logo/.
 */
const { chromium } = require('playwright');
const { mkdtempSync, readFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { startEditor, stepper, expect, settled, shoot, useShots, panelTab, selectBlock, boxOf, verifyNow } = require('./editor-server.cjs');
const { barOverflow, contrastOf } = require('./bar-check.cjs');

useShots('builder-07-logo');
const DOWNLOADS = mkdtempSync(join(tmpdir(), 'logo-'));
const TOP = 'site-top';
const FOOTER = 'site-footer';
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

async function fresh(browser, url, w) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  await page.goto(`${url}/?w=${w}&all=1`, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  return { context, page, errors };
}

const storedSite = (page) => page.evaluate(() => localStorage.getItem('layout-editor:site'));
const logoOf = async (page) => JSON.parse(await storedSite(page)).logo;
const fingerprint = (page) => page.evaluate(() => JSON.stringify({
  site: localStorage.getItem('layout-editor:site'),
  boxes: [...document.querySelectorAll('[data-testid=page] .lp-box')].map((el) => [el.dataset.block, el.style.left, el.style.top, el.style.width, el.style.height, el.textContent]),
}));

async function press(page, redo) {
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press(redo ? `${MOD}+Shift+z` : `${MOD}+z`);
  await settled(page);
}

async function sitePanel(page) {
  await selectBlock(page, TOP);
  await panelTab(page, 'block');
  await settled(page);
}

async function undoable(page, name, edit) {
  await settled(page);
  const before = await fingerprint(page);
  await edit();
  await settled(page);
  const after = await fingerprint(page);
  expect(after !== before, `${name}: the edit changed nothing`);
  await press(page, false);
  expect((await fingerprint(page)) === before, `${name}: undo did not restore the site and layout`);
  await press(page, true);
  expect((await fingerprint(page)) === after, `${name}: redo did not give the edit back`);
  await sitePanel(page);
}

const markStyle = (locator) => locator.evaluate((el) => {
  const s = getComputedStyle(el);
  return { text: el.dataset.initial ?? el.textContent, bg: s.backgroundColor, fg: s.color, image: s.backgroundImage, width: el.offsetWidth, height: el.offsetHeight };
});

async function stepDefault(page) {
  const side = await markStyle(page.getByTestId('site-mark'));
  const foot = await markStyle(boxOf(page, FOOTER).locator('.lc-mark'));
  await sitePanel(page);
  const panel = await markStyle(page.getByTestId('logo-preview'));
  for (const [name, m] of [['sidebar', side], ['footer', foot], ['panel', panel]]) {
    expect(m.text === 'F', `${name} mark is "${m.text}", not F`);
    expect(contrastOf(m.bg, m.fg) >= 4.5, `${name} letter contrast ${contrastOf(m.bg, m.fg).toFixed(2)}`);
  }
  expect((await page.getByTestId('logo-remove').count()) === 0, 'Remove shown without a logo');
  expect((await logoOf(page)) === undefined, 'an unedited site stores a logo');
  return `F on ${side.bg}, letter ${side.fg} (${contrastOf(side.bg, side.fg).toFixed(1)}:1)`;
}

async function clean(page, name) {
  const verified = await verifyNow(page);
  expect(/Verified: 0 violations/.test(verified), `${name}: ${verified}`);
  const overflow = await page.evaluate(barOverflow);
  expect(overflow.length === 0, `${name}: ${overflow.join('; ')}`);
}

/** A shot of one band without the editor's selection chrome over it. */
async function bandShot(page, name, id) {
  await page.addStyleTag({ content: '.chrome, .plus, .insert-line { visibility: hidden !important; }' });
  await shoot(page, name, boxOf(page, id));
  await page.evaluate(() => document.querySelectorAll('style').forEach((el) => { if (el.textContent?.startsWith('.chrome, .plus')) el.remove(); }));
}

async function stepTop(page, w) {
  await bandShot(page, `navbar-before-${w}.png`, TOP);
  await bandShot(page, `footer-before-${w}.png`, FOOTER);
  await sitePanel(page);
  await undoable(page, 'show the logo in the menu bar', () => page.getByTestId('logo-top').check());
  const mark = await markStyle(boxOf(page, TOP).locator('.lc-mark'));
  expect(mark.text === 'F' && Math.abs(mark.width - mark.height) <= 1, `menu mark ${JSON.stringify(mark)}`);
  expect(JSON.stringify(await logoOf(page)) === '{"top":true}', `stored ${JSON.stringify(await logoOf(page))}`);
  await clean(page, `initial in the bar at ${w}`);
  await bandShot(page, `navbar-initial-${w}.png`, TOP);
  return `square ${Math.round(mark.width)} px mark before the name`;
}

async function upload(page, name, mimeType, buffer) {
  await page.getByTestId('logo-file').setInputFiles({ name, mimeType, buffer });
}

async function stepBadFiles(page) {
  const before = await storedSite(page);
  await upload(page, 'logo.gif', 'image/gif', Buffer.from('GIF89a'));
  const typeError = await page.getByTestId('logo-error').innerText();
  expect(/PNG, JPEG, WebP or SVG/.test(typeError), `type message: ${typeError}`);
  await upload(page, 'huge.png', 'image/png', Buffer.alloc(2 * 1024 * 1024 + 1, 1));
  await page.getByTestId('logo-error').filter({ hasText: /too big/ }).waitFor();
  const bigError = await page.getByTestId('logo-error').innerText();
  expect((await storedSite(page)) === before, 'a rejected file changed the site');
  return `"${typeError}" / "${bigError}"`;
}

/** A 600 x 200 PNG drawn in the page: a wide logo. */
async function widePng(page) {
  const url = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 200;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1d4d3a';
    ctx.fillRect(0, 0, 600, 200);
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath();
    ctx.arc(100, 100, 70, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(200, 70, 360, 60);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(url.split(',')[1], 'base64');
}

async function stepUpload(page) {
  const png = await widePng(page);
  await undoable(page, 'upload a logo', async () => {
    await upload(page, 'wide.png', 'image/png', png);
    await page.waitForFunction(() => /"image"/.test(localStorage.getItem('layout-editor:site') ?? ''));
  });
  const logo = await logoOf(page);
  expect(logo.top === true && logo.image.width === 256 && logo.image.height === 85, `stored ${logo.image.width} x ${logo.image.height}`);
  expect(/^data:image\/png;base64,/.test(logo.image.src), 'not stored as a PNG data URL');
  const bar = await markStyle(boxOf(page, TOP).locator('.lc-mark'));
  const foot = await markStyle(boxOf(page, FOOTER).locator('.lc-mark'));
  expect(bar.image.includes('data:image/png') && foot.image.includes('data:image/png'), 'the marks do not draw the logo');
  // logo m = round(3 * 256 / 85) = 9: a box 4.5 em wide at the bar's text size.
  const size = await boxOf(page, TOP).locator('.lc-brand').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(Math.abs(bar.width - 4.5 * size) <= 1, `bar mark ${bar.width} px, not 4.5 em of ${size}`);
  expect((await page.getByTestId('site-mark').getAttribute('src')) === logo.image.src, 'the sidebar does not show the logo');
  return `256 x 85 PNG; bar mark ${Math.round(bar.width)} x ${Math.round(bar.height)} px`;
}

async function pick(page, choice) {
  await sitePanel(page);
  await page.locator(`[data-testid=navbar-style][data-arrangement=${choice}]`).click();
  await settled(page);
}

async function stepArrangements(page, w) {
  for (const choice of ['inline', 'split', 'middle', 'centred', 'button', 'compact']) {
    await pick(page, choice);
    await clean(page, `${choice} with the logo at ${w}`);
  }
  await pick(page, 'inline');
  await bandShot(page, `navbar-logo-${w}.png`, TOP);
  await bandShot(page, `footer-logo-${w}.png`, FOOTER);
  return 'six arrangements, 0 violations, no overlap';
}

async function stepSvg(page) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 60"><rect width="120" height="60" rx="8" fill="#3a5"/></svg>';
  await upload(page, 'logo.svg', 'image/svg+xml', Buffer.from(svg));
  await page.waitForFunction(() => /svg\+xml/.test(localStorage.getItem('layout-editor:site') ?? ''));
  const logo = await logoOf(page);
  expect(logo.image.width === 120 && logo.image.height === 60, `svg ${logo.image.width} x ${logo.image.height}`);
  await clean(page, 'svg logo');
  return '120 x 60 from the viewBox';
}

async function stepRemove(page) {
  await sitePanel(page);
  await undoable(page, 'remove the logo', () => page.getByTestId('logo-remove').click());
  expect(JSON.stringify(await logoOf(page)) === '{"top":true}', `stored ${JSON.stringify(await logoOf(page))}`);
  const site = await storedSite(page);
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  expect((await storedSite(page)) === site, 'the site changed on reload');
  expect((await markStyle(boxOf(page, TOP).locator('.lc-mark'))).text === 'F', 'the bar lost its initial');
  return 'back to the initial; reload keeps it';
}

async function stepInitialFollows(page) {
  await sitePanel(page);
  const before = await markStyle(page.getByTestId('site-mark'));
  await page.getByTestId('site-name-input').fill('Juniper Roasters');
  await settled(page);
  const renamed = await markStyle(boxOf(page, TOP).locator('.lc-mark'));
  expect(renamed.text === 'J' && (await page.getByTestId('site-mark').getAttribute('data-initial')) === 'J', `renamed mark ${renamed.text}`);
  await panelTab(page, 'style');
  const look = page.locator('[data-testid^=look-][role=radio][aria-checked=false]').first();
  const id = await look.getAttribute('data-testid');
  await look.click();
  await page.waitForFunction((bg) => getComputedStyle(document.querySelector('[data-testid=site-mark]')).backgroundColor !== bg, before.bg, { timeout: 10_000 }).catch(() => undefined);
  await settled(page);
  const after = await markStyle(boxOf(page, FOOTER).locator('.lc-mark'));
  expect(contrastOf(after.bg, after.fg) >= 4.5, `${id}: letter contrast ${contrastOf(after.bg, after.fg).toFixed(2)}`);
  expect(after.bg !== before.bg || after.fg !== before.fg, `${id}: the mark kept ${before.bg}`);
  return `J; ${id}: ${after.bg} / ${after.fg}`;
}

async function stepPreviewDownload(page, dir) {
  const png = await widePng(page);
  await sitePanel(page);
  await upload(page, 'wide.png', 'image/png', png);
  await page.waitForFunction(() => /image\/png/.test(localStorage.getItem('layout-editor:site') ?? ''));
  const src = (await logoOf(page)).image.src;
  await page.getByTestId('preview').click();
  const frame = page.frameLocator('[data-testid=preview-frame]');
  await frame.locator('#page .lp-box').first().waitFor({ timeout: 60_000 });
  const icon = await frame.locator('link[rel=icon]').getAttribute('href');
  expect(icon === src, 'Preview has no logo icon');
  const mark = await markStyle(frame.locator('[data-block=site-top] .lc-mark'));
  expect(mark.image.includes('data:image/png'), 'Preview does not draw the logo');
  await frame.locator('[data-block=site-top] a.lc-link', { hasText: /^Shop$/ }).click();
  await page.waitForFunction(() => document.querySelector('[data-testid=preview-page]')?.textContent === 'Shop', null, { timeout: 10_000 });
  expect((await markStyle(frame.locator('[data-block=site-top] .lc-mark'))).image.includes('data:image/png'), 'the logo is gone on Shop');
  await shoot(page, 'preview-logo.png', page.getByTestId('preview-frame'));
  await page.keyboard.press('Escape');
  await page.getByTestId('preview-frame').waitFor({ state: 'detached' });
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()]);
  const path = join(dir, file.suggestedFilename());
  await file.saveAs(path);
  const html = readFileSync(path, 'utf8');
  expect(html.includes(`<link rel="icon" href="${src}">`) && html.includes('id="lp-logo"'), 'Download has no logo');
  return `Preview draws it on Home and Shop; ${file.suggestedFilename()} ships it as its icon`;
}

async function main() {
  const server = await startEditor();
  const browser = await chromium.launch();
  const { results, step } = stepper();
  try {
    for (const w of [1440, 820, 390]) {
      const { context, page, errors } = await fresh(browser, server.url, w);
      if (w === 1440) await step('the default mark is the initial on a theme colour', () => stepDefault(page));
      await step(`${w}: the initial in the menu bar, one undo step`, () => stepTop(page, w));
      if (w === 1440) await step('a wrong type and a too-big file are refused', () => stepBadFiles(page));
      await step(`${w}: an uploaded logo paints every mark, one undo step`, () => stepUpload(page));
      await step(`${w}: each arrangement verifies with the logo`, () => stepArrangements(page, w));
      if (w === 1440) {
        await step('an SVG logo keeps its viewBox shape', () => stepSvg(page));
        await step('remove is one undo step; reload keeps the site', () => stepRemove(page));
        await step('the initial follows the name and the Look', () => stepInitialFollows(page));
        await step('Preview and Download draw the logo', () => stepPreviewDownload(page, DOWNLOADS));
      }
      await step(`${w}: no page or console errors`, async () => { expect(errors.length === 0, errors.join('\n')); return 'clean'; });
      await context.close();
    }
  } finally {
    await browser.close();
    await server.stop();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length === 0 ? `builder-07-logo: all ${results.length} steps passed` : `builder-07-logo: ${failed.length} of ${results.length} steps failed`);
  process.exitCode = failed.length === 0 ? 0 : 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
