/**
 * Home is the home page, never the engine sample (R37, docs/editor/starter.md). Checks:
 *   1. A browser that has only the engine explainer "Sample page", stored before the starter existed (the exact
 *      storage of the user's browser, builder-07-home.json: no site, no starter or clean-up marker), loads the
 *      starter site: the sidebar lists Fernwood Coffee's pages and no Sample page, the house icon is on Home, Home
 *      is open and verifies with 0 violations, and the menu and footer are a fresh visitor's.
 *   2. One undo restores the Sample page and its storage byte for byte; a reload does not run it again.
 *   3. In Preview, the brand leads Home.
 *   4. An empty store with a site opens Home, not a Sample page.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-home/.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, useShots, verifyNow } = require('./editor-server.cjs');
const FIXTURE = require('./builder-07-home.json');

useShots('builder-07-home');
const PAGES = ['Home', 'Shop', 'Ridge single origin', 'Gifts', 'Coffee club', 'Brewing guide', 'About', 'Contact', 'FAQ', 'Shipping & returns', 'Thank you'];
const MENU = ['Shop', 'Gifts', 'Coffee club', 'Brewing guide', 'About', 'Contact'];
const HOUSE = 'M4 11 12 4l8 7M6 10v10h12V10';
/** The starter Home's hero block (its title is drawn a line per element, so it is found by id, not text). */
const HERO = '[data-block="home-hero"]';
const SAMPLE_KEY = `layout-editor:page:${FIXTURE.page.id}`;
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

const items = async (page) => (await page.getByTestId('page-item').allInnerTexts()).map((n) => n.trim());
const houses = (page) => page.getByTestId('page-item').evaluateAll((els, d) => els.map((el) => el.querySelector('svg path')?.getAttribute('d') === d), HOUSE);
const stored = (page) => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));

async function seed(page, url) {
  await page.goto(`${url}/?w=1440`, { waitUntil: 'load' });
  await page.evaluate(({ index, key, doc }) => {
    localStorage.clear();
    localStorage.setItem('layout-editor:index', JSON.stringify(index));
    localStorage.setItem(key, JSON.stringify(doc));
  }, { index: FIXTURE.index, key: SAMPLE_KEY, doc: FIXTURE.page });
  await page.reload({ waitUntil: 'load' });
  await settled(page);
}

async function brandLeadsHome(page, url) {
  await seed(page, url);
  await page.locator('[data-testid=page-item][data-page-id="shop"]').click();
  await settled(page);
  await page.getByTestId('preview').click();
  const frame = page.frameLocator('[data-testid=preview-frame]');
  await frame.locator('.lc-brand').first().click();
  await frame.locator(HERO).first().waitFor({ timeout: 10_000 });
  await page.getByTestId('exit-preview').click();
  return 'from Shop, the Preview brand opens Home';
}

async function freshSite(page, url) {
  await page.goto(`${url}/?w=1440`, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  return page.evaluate(() => localStorage.getItem('layout-editor:site'));
}

async function stepLanding(page, url) {
  const fresh = await freshSite(page, url);
  await seed(page, url);
  const names = await items(page);
  expect(JSON.stringify(names) === JSON.stringify(PAGES), `sidebar: ${names.join(', ')}`);
  const icons = await houses(page);
  expect(icons[0] === true && icons.filter(Boolean).length === 1, `house icons: ${icons.join(', ')}`);
  expect((await page.getByTestId('page-title').inputValue()) === 'Home', 'Home is not open');
  const index = await page.evaluate(() => JSON.parse(localStorage.getItem('layout-editor:index')));
  expect(index.current === 'home' && index.pages[0].id === 'home', `index: ${JSON.stringify(index).slice(0, 120)}`);
  expect(!index.pages.some((p) => p.title === 'Sample page'), 'a Sample page is stored');
  const site = await page.evaluate(() => localStorage.getItem('layout-editor:site'));
  expect(site === fresh && JSON.parse(site).footer, `site: ${site}, a fresh visitor's: ${fresh}`);
  const menu = await page.locator('[data-block=site-top]').first().innerText();
  for (const title of MENU) expect(menu.includes(title), `the menu has no "${title}": ${menu}`);
  const verified = await verifyNow(page);
  expect(/Verified: 0 violations/.test(verified), verified);
  await page.keyboard.press('Escape');
  await shoot(page, 'after-1440.png');
  return `${names.length} pages, Home first and open; ${verified}`;
}

async function stepUndo(page) {
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press(`${MOD}+z`);
  await settled(page);
  const names = await items(page);
  expect(JSON.stringify(names) === JSON.stringify(['Sample page']), `after undo: ${names.join(', ')}`);
  expect((await page.getByTestId('page-title').inputValue()) === 'Sample page', 'the Sample page is not open');
  const after = await stored(page);
  expect(after[SAMPLE_KEY] === JSON.stringify(FIXTURE.page), 'the Sample page changed');
  const index = JSON.parse(after['layout-editor:index']);
  expect(JSON.stringify(index.pages) === JSON.stringify(FIXTURE.index.pages), `index: ${JSON.stringify(index)}`);
  await shoot(page, 'before-1440.png');
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  const again = await items(page);
  expect(JSON.stringify(again) === JSON.stringify(['Sample page']), `a reload ran it again: ${again.join(', ')}`);
  return 'one undo restores the Sample page; a reload keeps it';
}

async function stepEmpty(page, url) {
  await page.evaluate(() => {
    const site = localStorage.getItem('layout-editor:site');
    localStorage.clear();
    localStorage.setItem('layout-editor:site', site);
  });
  await page.goto(`${url}/?w=1440`, { waitUntil: 'load' });
  await settled(page);
  const title = await page.getByTestId('page-title').inputValue();
  const names = await items(page);
  expect(title === 'Home' && JSON.stringify(names) === '["Home"]', `empty store opened "${title}": ${names.join(', ')}`);
  expect((await page.locator(`[data-testid=page] ${HERO}`).count()) > 0, 'Home is not the starter Home');
  return 'Home';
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
    await step('a browser with only the engine Sample page gets the starter, Home open', () => stepLanding(page, server.url));
    await step('one undo restores the Sample page, and a reload does not run it again', () => stepUndo(page));
    await step('the brand leads Home', () => brandLeadsHome(page, server.url));
    await step('an empty store opens Home, not a Sample page', () => stepEmpty(page, server.url));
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
