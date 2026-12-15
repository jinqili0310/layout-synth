/**
 * The test pages on the landing site (R26, docs/editor/test-pages.md). Checks:
 *   1. A fresh browser lands on Home with the 5 starter pages in the menu and every test page (model/testPages.ts)
 *      in the sidebar's collapsed "Test pages" group and in All pages, left out of the menu.
 *   2. Every test page opens from All pages, lays out, and verifies with 0 violations (the 998-block one, 1000 with the top and footer, too).
 *   3. A browser saved before R26 (starter pages only): "Add the test pages" adds every missing one, left out of the
 *      menu, keeping the open page; the button then says they are added (idempotent); one undo removes them all,
 *      restoring the site and the page list exactly; `?pages=all` adds them on load.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-testpages/.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, useShots, verifyNow } = require('./editor-server.cjs');

useShots('builder-07-testpages');
const STARTER = ['Home', 'Shop', 'About', 'Contact', 'Thank you'];
const TESTS = {
  'test-engine': 'Engine explainer',
  'test-website': 'Website sample',
  'test-every-kind': 'Every block kind',
  'test-random-1-30': 'Random page · seed 1 · 30 blocks',
  'test-random-2-200': 'Random page · seed 2 · 200 blocks',
  'test-random-3-998': 'Random page · seed 3 · 998 blocks',
};
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

const siteItems = (page) => page.locator('[data-testid=page-item]:not([data-testid=test-page-list] *)').allInnerTexts();
const menuText = (page) => page.locator('[data-block=site-top]').first().innerText();
const cardIds = (page) => page.getByTestId('page-card').evaluateAll((els) => els.map((el) => el.dataset.pageId));

async function stepLanding(page) {
  const names = (await siteItems(page)).map((n) => n.trim());
  expect(JSON.stringify(names) === JSON.stringify(STARTER), `site pages: ${names.join(', ')}`);
  expect((await page.getByTestId('page-title').inputValue()) === 'Home', 'Home is not open');
  const group = page.getByTestId('test-page-group');
  expect((await group.getAttribute('aria-expanded')) === 'false', 'the test group is open at rest');
  expect((await group.innerText()).includes(String(Object.keys(TESTS).length)), `group: ${await group.innerText()}`);
  await group.click();
  const tests = await page.getByTestId('test-page-list').getByTestId('page-item').evaluateAll((els) => els.map((el) => [el.dataset.pageId, el.textContent.trim()]));
  expect(JSON.stringify(tests) === JSON.stringify(Object.entries(TESTS)), `test pages: ${JSON.stringify(tests)}`);
  const menu = await menuText(page);
  for (const title of Object.values(TESTS)) expect(!menu.includes(title), `the menu links "${title}"`);
  await shoot(page, 'sidebar-1440.png');
  await group.click();
  await page.getByTestId('all-pages-open').click();
  const ids = await cardIds(page);
  for (const id of Object.keys(TESTS)) expect(ids.includes(id), `no card for ${id}`);
  for (const id of Object.keys(TESTS)) {
    const box = page.locator(`[data-testid=page-card][data-page-id="${id}"] [data-testid=page-card-menu]`);
    expect(!(await box.isChecked()), `${id} is in the menu`);
  }
  expect((await page.getByTestId('all-pages-add-tests').isDisabled()), 'the add button is enabled with nothing missing');
  await shoot(page, 'all-pages-1440.png');
  await page.getByTestId('all-pages-close').click();
  return `${names.length} site pages, ${tests.length} test pages, ${ids.length} cards`;
}

async function stepOpenEach(page) {
  const out = [];
  for (const [id, title] of Object.entries(TESTS)) {
    await page.getByTestId('all-pages-open').click();
    await page.locator(`[data-testid=page-card][data-page-id="${id}"] [data-testid=page-card-open]`).click();
    await settled(page, 180_000);
    expect((await page.getByTestId('page-title').inputValue()) === title, `${id} did not open`);
    const verified = await verifyNow(page, 180_000);
    expect(/Verified: 0 violations/.test(verified), `${title}: ${verified}`);
    await page.keyboard.press('Escape');
    if (id === 'test-every-kind') await shoot(page, 'every-kind-1440.png');
    const status = await page.getByTestId('status').innerText();
    const [, done, all] = /(\d+) of (\d+) blocks laid out/.exec(status) ?? [];
    expect(done !== undefined && done === all, `${title}: ${status}`);
    out.push(`${title.replace('Random page · ', '')}: ${all} laid out`);
  }
  return out.join('; ');
}

/** Turns this browser's storage into one saved before R26: the starter pages only, none of them hidden. */
async function stripTests(page) {
  await page.evaluate(() => {
    const isTest = (id) => id.startsWith('test-');
    const index = JSON.parse(localStorage.getItem('layout-editor:index'));
    for (const p of index.pages) if (isTest(p.id)) localStorage.removeItem(`layout-editor:page:${p.id}`);
    localStorage.setItem('layout-editor:index', JSON.stringify({ ...index, current: 'home', pages: index.pages.filter((p) => !isTest(p.id)) }));
    const site = JSON.parse(localStorage.getItem('layout-editor:site'));
    delete site.hidden;
    localStorage.setItem('layout-editor:site', JSON.stringify(site));
  });
  await page.reload({ waitUntil: 'load' });
  await settled(page);
}

const fingerprint = (page) => page.evaluate(() => JSON.stringify({
  site: localStorage.getItem('layout-editor:site'),
  pages: JSON.parse(localStorage.getItem('layout-editor:index')).pages.map((p) => p.id),
  items: [...document.querySelectorAll('[data-testid=page-item]')].map((el) => el.textContent),
  boxes: [...document.querySelectorAll('[data-testid=page] .lp-box')].map((el) => [el.dataset.block, el.style.left, el.style.top, el.style.width]),
}));

async function press(page, redo) {
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press(redo ? `${MOD}+Shift+z` : `${MOD}+z`);
  await settled(page);
}

async function stepAdd(page) {
  await stripTests(page);
  expect((await page.getByTestId('test-page-group').count()) === 0, 'a test group with no test pages');
  await page.getByTestId('page-item').filter({ hasText: 'Shop' }).click();
  await settled(page);
  const before = await fingerprint(page);
  await page.getByTestId('all-pages-open').click();
  const add = page.getByTestId('all-pages-add-tests');
  const n = Object.keys(TESTS).length;
  expect((await add.innerText()).includes(`(${n})`), `button: ${await add.innerText()}`);
  await add.click();
  await settled(page);
  expect(await add.isDisabled(), 'the add button stays enabled');
  expect((await add.innerText()).includes('added'), `button after: ${await add.innerText()}`);
  const ids = await cardIds(page);
  expect(Object.keys(TESTS).every((id) => ids.includes(id)) && ids.length === STARTER.length + n, `cards: ${ids.join(', ')}`);
  await page.getByTestId('all-pages-close').click();
  expect((await page.getByTestId('page-title').inputValue()) === 'Shop', 'adding moved off the open page');
  const menu = await menuText(page);
  for (const title of Object.values(TESTS)) expect(!menu.includes(title), `the menu links "${title}" after adding`);
  const after = await fingerprint(page);
  await press(page, false);
  expect((await fingerprint(page)) === before, 'one undo did not remove every added page');
  await press(page, true);
  expect((await fingerprint(page)) === after, 'redo did not add them back');
  return `${n} added to Shop's browser; idempotent; one undo step`;
}

async function stepQuery(page, url) {
  await stripTests(page);
  await page.goto(`${url}/?pages=all`, { waitUntil: 'load' });
  await settled(page);
  const ids = await page.evaluate(() => JSON.parse(localStorage.getItem('layout-editor:index')).pages.map((p) => p.id));
  expect(Object.keys(TESTS).every((id) => ids.includes(id)), `?pages=all: ${ids.join(', ')}`);
  const names = (await siteItems(page)).map((s) => s.trim());
  expect(JSON.stringify(names) === JSON.stringify(STARTER), `site pages after ?pages=all: ${names.join(', ')}`);
  await page.goto(`${url}/?pages=all`, { waitUntil: 'load' });
  await settled(page);
  const again = await page.evaluate(() => JSON.parse(localStorage.getItem('layout-editor:index')).pages.length);
  expect(again === ids.length, `a second ?pages=all changed the count: ${again}`);
  return `${ids.length} pages`;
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
    await page.goto(server.url, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await settled(page);
    await step('a fresh browser lists every test page, out of the menu', () => stepLanding(page));
    await step('every test page opens and verifies with 0 violations', () => stepOpenEach(page));
    await step('an older browser adds the test pages once, as one undo step', () => stepAdd(page));
    await step('?pages=all adds them on load, once', () => stepQuery(page, server.url));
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
