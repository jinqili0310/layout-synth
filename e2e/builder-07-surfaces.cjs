/**
 * Surfaces (R34 footer, R35 cards, R36 card icons; docs/editor/site.md, docs/editor/blocks.md), on the starter at
 * 1440, 820 and 390 px in the Classic and Letter Looks:
 *   1. Gifts, Home and Shop: every card and price panel is padded alike on all sides (1.5 em), its list markers
 *      inside the padding, no accent bar drawn over its rounded border, no empty icon square; sibling cards of a
 *      run share one width.
 *   2. The footer is one surface: no inner panel, padding alike above and below, no page band below it, its left
 *      edge on the content's; brand, Shop and Help columns side by side at 8+ columns and stacked on a phone; a
 *      © bottom line and real Help links.
 *   3. Each page verifies with 0 violations.
 * Then, at 1440 and 390 px: a card's icon is chosen from the Block tab (drawn, one undo step) and set back to None;
 * a Help link is removed in the footer's Block tab (one undo step); footer links navigate in Preview; and an R26
 * browser's footer text migrates to the new footer. No page or console error is allowed. Screenshots go to
 * docs/layout/e2e-screenshots/builder-07-surfaces/; SURF_SHOTS=before names them "before" (for a run on the old
 * site, e.g. EDITOR_URL=https://jinqili0310.github.io/layout-synth/ before this branch is deployed).
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, useShots, panelTab, selectBlock, boxOf, verifyNow, laidOut, outlineIds } = require('./editor-server.cjs');
const { readPage, surfaceProblems, widthProblems, footerProblems } = require('./surfaces-measure.cjs');

useShots('builder-07-surfaces');
const PREFIX = process.env.SURF_SHOTS === 'before' ? 'before' : 'after';
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const RUNS = {
  Gifts: [['gifts-card-1', 'gifts-card-2', 'gifts-card-3'], ['gifts-mug', 'gifts-tasting']],
  Home: [['home-house', 'home-ridge', 'home-night']],
  Shop: [['shop-house', 'shop-ridge', 'shop-night']],
};

async function fresh(browser, url, w, query = '') {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('dialog', (d) => d.accept());
  await page.goto(`${url}/?w=${w}&all=1${query}`, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  return { context, page, errors };
}

async function openPage(page, name) {
  await page.getByTestId('page-item').filter({ hasText: new RegExp(`^\\s*${name}\\s*$`) }).click();
  await settled(page);
  await laidOut(page, (await outlineIds(page)).length);
}

async function usePack(page, id) {
  await panelTab(page, 'style');
  await page.getByTestId(`look-${id}`).click();
  await page.locator(`[data-testid=page][data-theme="${id}"]`).waitFor();
  await settled(page);
}

async function press(page, redo) {
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press(redo ? `${MOD}+Shift+z` : `${MOD}+z`);
  await settled(page);
}

/** A screenshot of the canvas around the blocks `ids` (the scaled page is taller than the window, so it is clipped). */
async function shootRun(page, name, ids) {
  await boxOf(page, ids[0]).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await settled(page);
  const clip = await page.evaluate((ids) => {
    const rects = ids.map((id) => document.querySelector(`[data-testid=page] .lp-box[data-block="${id}"]`)?.getBoundingClientRect()).filter(Boolean);
    const view = document.querySelector('[data-testid=page]')?.getBoundingClientRect();
    const top = Math.max(0, Math.min(...rects.map((r) => r.top)) - 24);
    const bottom = Math.min(innerHeight, Math.max(...rects.map((r) => r.bottom)) + 24);
    const left = Math.max(0, (view?.left ?? 0));
    const right = Math.min(innerWidth, (view?.right ?? innerWidth));
    return { x: left, y: top, width: right - left, height: bottom - top };
  }, ids);
  await shoot(page, name, undefined, clip);
}

/** Every page with cards: surfaces, matching widths and the footer measured; 0 violations; screenshots (taken first, so a red run on the old code has them too). */
async function stepPages(page, w, look) {
  const notes = [];
  const problems = [];
  for (const [name, groups] of Object.entries(RUNS)) {
    await openPage(page, name);
    if (name !== 'Shop') await shootRun(page, `${PREFIX}-${name.toLowerCase()}-${w}-${look}.png`, groups.flat());
    if (name === 'Gifts') await shoot(page, `${PREFIX}-footer-${w}-${look}.png`, boxOf(page, 'site-footer'));
    const data = await page.evaluate(readPage);
    const found = [...surfaceProblems(data), ...widthProblems(data, groups), ...footerProblems(data, w >= 820)];
    if (found.length > 0) problems.push(`${name}: ${found.join('; ')}`);
    const verified = await verifyNow(page);
    if (!/Verified: 0 violations/.test(verified)) problems.push(`${name}: ${verified}`);
    const widths = groups[0].map((id) => data.boxes.find((b) => b.id === id)?.width).join('/');
    notes.push(`${name} ${widths}`);
  }
  expect(problems.length === 0, problems.join(' | '));
  return `${notes.join(', ')}; footer in ${w >= 820 ? 'columns' : 'a stack'}`;
}

async function stepIcon(page) {
  await openPage(page, 'Home');
  await selectBlock(page, 'home-house');
  await panelTab(page, 'block');
  const icons = () => boxOf(page, 'home-house').locator('.lc-icon').count();
  expect((await icons()) === 0, 'an icon is drawn before one is chosen');
  const height = await boxOf(page, 'home-house').evaluate((el) => el.style.height);
  await page.getByTestId('icon-cup').focus();
  await page.keyboard.press('Space');
  await settled(page);
  const cls = await boxOf(page, 'home-house').locator('.lc-icon').getAttribute('class');
  expect(/lc-icon-cup/.test(cls ?? ''), `icon class ${cls}`);
  const mask = await boxOf(page, 'home-house').locator('.lc-icon').evaluate((el) => getComputedStyle(el).maskImage || getComputedStyle(el).webkitMaskImage);
  expect(/^url\(/.test(mask), `icon mask ${mask}`);
  await press(page, false);
  expect((await icons()) === 0, 'undo left the icon');
  expect((await boxOf(page, 'home-house').evaluate((el) => el.style.height)) === height, 'undo changed the card height');
  await press(page, true);
  expect((await icons()) === 1, 'redo lost the icon');
  await selectBlock(page, 'home-house');
  await panelTab(page, 'block');
  await page.getByTestId('icon-none').focus();
  await page.keyboard.press('Space');
  await settled(page);
  expect((await icons()) === 0, 'None left the icon');
  return `cup drawn in the accent colour, undo and redo; None removes it (height ${height})`;
}

async function stepHelp(page) {
  await selectBlock(page, 'site-footer');
  await panelTab(page, 'block');
  const rows = page.getByTestId('help-link');
  expect((await rows.count()) === 3, `${await rows.count()} Help links`);
  const text = () => boxOf(page, 'site-footer').innerText();
  const before = await text();
  await rows.first().getByTestId('help-link-remove').click();
  await settled(page);
  expect(!(await text()).includes('FAQ'), 'FAQ still in the footer');
  await press(page, false);
  expect((await text()) === before, 'undo did not restore the footer');
  return `${await rows.count()} Help links; FAQ removed and restored by undo`;
}

async function stepPreview(page) {
  await page.getByTestId('preview').click();
  const frame = page.frameLocator('[data-testid=preview-frame]');
  await frame.locator('#page .lp-box').first().waitFor({ timeout: 60_000 });
  const shown = (t) => page.waitForFunction((x) => document.querySelector('[data-testid=preview-page]')?.textContent === x, t, { timeout: 10_000 });
  const links = await frame.locator('[data-block=site-footer] a:not([tabindex="-1"])').allInnerTexts();
  await frame.locator('[data-block=site-footer] a', { hasText: /^FAQ$/ }).click();
  await shown('FAQ');
  await frame.locator('[data-block=site-footer] a', { hasText: /^Contact us$/ }).click();
  await shown('Contact');
  await page.keyboard.press('Escape');
  await page.getByTestId('preview-frame').waitFor({ state: 'detached' });
  return `FAQ → FAQ, Contact us → Contact (${links.join(', ')})`;
}

async function stepMigrate(browser, url, w) {
  const { context, page, errors } = await fresh(browser, url, w, '&seed=r26');
  await page.goto(`${url}/?w=${w}`, { waitUntil: 'load' });
  await settled(page);
  const footer = await page.evaluate(() => JSON.parse(localStorage.getItem('layout-editor:site') ?? '{}').footer);
  await context.close();
  const want = { text: '14 Mill Lane, Bridgeford. Open every day from 7 to 5.', help: [{ page: 'faq' }, { page: 'shipping' }, { page: 'contact', label: 'Contact us' }], note: '\u00A9 2026 Fernwood Coffee' };
  expect(JSON.stringify(footer) === JSON.stringify(want), `footer ${JSON.stringify(footer)}`);
  expect(errors.length === 0, errors.join('\n'));
  return JSON.stringify(footer);
}

async function main() {
  const server = await startEditor();
  const browser = await chromium.launch();
  const { results, step } = stepper();
  try {
    for (const w of [1440, 820, 390]) {
      for (const look of ['classic', 'letter']) {
        const { context, page, errors } = await fresh(browser, server.url, w);
        await usePack(page, look);
        await step(`${w} ${look}: surfaces, matching widths, footer; 0 violations`, () => stepPages(page, w, look));
        if (look === 'classic' && w !== 820) {
          await step(`${w}: a card icon from the Block tab`, () => stepIcon(page));
          await step(`${w}: Help links edited in the footer's Block tab`, () => stepHelp(page));
          await step(`${w}: footer links navigate in Preview`, () => stepPreview(page));
        }
        await step(`${w} ${look}: no page or console errors`, async () => { expect(errors.length === 0, errors.join('\n')); return 'clean'; });
        await context.close();
      }
    }
    await step('an R26 footer migrates to the new footer', () => stepMigrate(browser, server.url, 1440));
  } finally {
    await browser.close();
    await server.stop();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length === 0 ? `builder-07-surfaces: all ${results.length} steps passed` : `builder-07-surfaces: ${failed.length} of ${results.length} steps failed`);
  process.exitCode = failed.length === 0 ? 0 : 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
