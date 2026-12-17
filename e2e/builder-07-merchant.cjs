/**
 * The landing site is a demo merchant's shop (R27, docs/editor/test-pages.md, docs/editor/starter.md). Checks:
 *   1. A fresh browser lists only Fernwood Coffee's pages, in the sidebar and in All pages: no test, random or
 *      engine page, no "Test pages" group and no control that adds them. The menu holds the pages a shopper browses.
 *   2. Every new ecommerce page opens, lays out every block and verifies with 0 violations; each is drawn, as its
 *      Preview exports it, at 1440 and 390 px.
 *   3. A browser from R26 (`?seed=r26`: the first five pages and every test page) with one test page edited: the next
 *      load in developer mode removes the unedited test pages, keeps the edited one, adds the missing shop pages; one undo restores the
 *      site, the page list and its order exactly, and redo applies it again.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-merchant/.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, useShots, verifyNow } = require('./editor-server.cjs');
const { join } = require('node:path');

useShots('builder-07-merchant');
const SHOTS = join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-07-merchant');
const PAGES = ['Home', 'Shop', 'Ridge single origin', 'Gifts', 'Coffee club', 'Brewing guide', 'About', 'Contact', 'FAQ', 'Shipping & returns', 'Thank you'];
const NEW = { ridge: 'Ridge single origin', gifts: 'Gifts', club: 'Coffee club', guide: 'Brewing guide', faq: 'FAQ', shipping: 'Shipping & returns' };
const MENU = ['Shop', 'Gifts', 'Coffee club', 'Brewing guide', 'About', 'Contact'];
const TEST_TITLES = ['Engine explainer', 'Website sample', 'Every block kind', 'Random page'];
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

const items = async (page) => (await page.getByTestId('page-item').allInnerTexts()).map((n) => n.trim());
const storedIds = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('layout-editor:index')).pages.map((p) => p.id));

async function openById(page, id) {
  await page.locator(`[data-testid=page-item][data-page-id="${id}"]`).click();
  await settled(page);
}

async function stepLanding(page) {
  const names = await items(page);
  expect(JSON.stringify(names) === JSON.stringify(PAGES), `sidebar: ${names.join(', ')}`);
  const ids = await storedIds(page);
  expect(!ids.some((id) => id.startsWith('test-')), `stored: ${ids.join(', ')}`);
  expect((await page.getByTestId('test-page-group').count()) === 0, 'a "Test pages" group');
  const menu = await page.locator('[data-block=site-top]').first().innerText();
  for (const title of MENU) expect(menu.includes(title), `the menu has no "${title}": ${menu}`);
  await page.getByTestId('all-pages-open').click();
  const cards = await page.getByTestId('page-card').evaluateAll((els) => els.map((el) => el.dataset.pageId));
  expect(cards.length === PAGES.length && !cards.some((id) => id.startsWith('test-')), `cards: ${cards.join(', ')}`);
  expect((await page.getByTestId('all-pages-add-tests').count()) === 0, 'an "Add the test pages" control');
  const text = await page.getByTestId('all-pages').innerText();
  for (const t of TEST_TITLES) expect(!text.includes(t), `All pages shows "${t}"`);
  await shoot(page, 'all-pages-1440.png');
  await page.getByTestId('all-pages-close').click();
  return `${names.length} pages; menu: ${MENU.join(', ')}`;
}

async function drawExport(browser, html, id) {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
    const view = await context.newPage();
    await view.setContent(html, { waitUntil: 'load' });
    await view.evaluate(() => document.fonts.ready);
    await view.screenshot({ path: join(SHOTS, `${id}-${width}.png`), fullPage: true, animations: 'disabled' });
    await context.close();
  }
}

async function stepNewPages(browser, page) {
  const out = [];
  for (const [id, title] of Object.entries(NEW)) {
    await openById(page, id);
    expect((await page.getByTestId('page-title').inputValue()) === title, `${id} did not open`);
    const status = await page.getByTestId('status').innerText();
    const [, done, all] = /(\d+) of (\d+) blocks laid out/.exec(status) ?? [];
    expect(done !== undefined && done === all, `${title}: ${status}`);
    const verified = await verifyNow(page);
    expect(/Verified: 0 violations/.test(verified), `${title}: ${verified}`);
    await page.keyboard.press('Escape');
    await page.getByTestId('preview').click();
    const html = await page.getByTestId('preview-frame').getAttribute('srcdoc');
    await page.getByTestId('exit-preview').click();
    expect(html && html.length > 1000, `${title}: no exported page`);
    await drawExport(browser, html, id);
    out.push(`${title} ${all} blocks`);
  }
  return out.join(', ');
}

const fingerprint = (page) => page.evaluate(() => JSON.stringify({
  site: localStorage.getItem('layout-editor:site'),
  pages: JSON.parse(localStorage.getItem('layout-editor:index')).pages.map((p) => [p.id, p.title, p.blocks]),
  stored: Object.keys(localStorage).filter((k) => k.startsWith('layout-editor:page:')).sort(),
  items: [...document.querySelectorAll('[data-testid=page-item]')].map((el) => el.textContent),
  title: document.querySelector('[data-testid=page-title]')?.value,
  boxes: [...document.querySelectorAll('[data-testid=page] .lp-box')].map((el) => [el.dataset.block, el.style.left, el.style.top, el.style.width]),
}));

async function press(page, redo) {
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press(redo ? `${MOD}+Shift+z` : `${MOD}+z`);
  await settled(page);
}

async function stepCleanup(page, url) {
  await page.evaluate(() => localStorage.clear());
  await page.goto(`${url}/?w=1440&seed=r26`, { waitUntil: 'load' });
  await settled(page);
  const old = await storedIds(page);
  expect(old.filter((id) => id.startsWith('test-')).length === 6, `R26 browser: ${old.join(', ')}`);
  await openById(page, 'test-website');
  await page.getByTestId('page-title').fill('My website draft');
  await page.getByTestId('page-title').press('Enter');
  await settled(page);
  await page.waitForTimeout(600);
  await shoot(page, 'r26-before-1440.png');
  // Developer mode keeps R27's behaviour for the edited test page; outside it R52 removes it too (builder-07-dev-tools).
  await page.goto(`${url}/?w=1440&dev=1`, { waitUntil: 'load' });
  await settled(page);
  const mid = await fingerprint(page);
  const ids = await storedIds(page);
  const tests = ids.filter((id) => id.startsWith('test-'));
  expect(JSON.stringify(tests) === JSON.stringify(['test-website']), `test pages left: ${tests.join(', ')}`);
  for (const id of Object.keys(NEW)) expect(ids.includes(id), `${id} not added`);
  expect((await page.getByTestId('page-title').inputValue()) === 'My website draft', 'the open, edited page changed');
  await shoot(page, 'r26-after-1440.png');
  await press(page, false);
  const back = await storedIds(page);
  expect(JSON.stringify(back) === JSON.stringify(old), `undo order: ${back.join(', ')}`);
  const site = await page.evaluate(() => JSON.parse(localStorage.getItem('layout-editor:site')));
  expect(site.hidden.includes('test-engine') && !site.hidden.includes('ridge'), `undo site: ${JSON.stringify(site.hidden)}`);
  await press(page, true);
  expect((await fingerprint(page)) === mid, 'redo did not apply the same change');
  await press(page, false);
  const undone = await fingerprint(page);
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  expect((await fingerprint(page)) === undone, 'a reload after undo migrated again');
  return `removed ${6 - 1} unedited test pages, kept the edited one, added ${Object.keys(NEW).length}; one undo restores ${old.length} pages in order`;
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
    await page.goto(`${server.url}/?w=1440`, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await settled(page);
    await step('a fresh browser lists only the merchant pages', () => stepLanding(page));
    await step('every new shop page lays out and verifies with 0 violations', () => stepNewPages(browser, page));
    await step('an R26 browser loses only its unedited test pages, as one undo step', () => stepCleanup(page, server.url));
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
