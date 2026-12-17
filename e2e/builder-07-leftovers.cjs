/**
 * A leftover engine sample leaves a merchant's site (R52, docs/editor/test-pages.md "Leftover engine pages"). The
 * user's browser kept an edited "Sample page" from before the starter (R37 keeps edited samples), so its site
 * "My site" listed it first in the sidebar and the menu bar. Checks:
 *   1. That browser's next load, outside developer mode, removes the Sample page from the sidebar and the menu bar,
 *      opens Home and says so in a notice that offers Undo, in the workspace's flow, covering no control (R54).
 *   2. The notice's Undo restores the Sample page and its storage byte for byte; a reload does not run it again.
 *   3. Developer mode (`?dev=1`) keeps the Sample page and shows no notice.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-dev-tools/.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, useShots } = require('./editor-server.cjs');
const FIXTURE = require('./builder-07-home.json');

useShots('builder-07-dev-tools');
const SAMPLE = FIXTURE.page.id;
const SAMPLE_KEY = `layout-editor:page:${SAMPLE}`;
const EDITED = { ...FIXTURE.page, blocks: FIXTURE.page.blocks.slice(0, -2) };

const items = async (page) => (await page.getByTestId('page-item').allInnerTexts()).map((n) => n.trim());
const canvasText = (page) => page.getByTestId('page').innerText();

/** The user's browser: the starter site renamed "My site", with an edited Sample page first and open. */
async function seed(page, url, query) {
  await page.goto(`${url}/?w=1440`, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  await page.evaluate(({ key, doc }) => {
    const index = JSON.parse(localStorage.getItem('layout-editor:index'));
    index.pages.unshift({ id: doc.id, title: doc.title, blocks: doc.blocks.length });
    index.current = doc.id;
    localStorage.setItem('layout-editor:index', JSON.stringify(index));
    localStorage.setItem(key, JSON.stringify(doc));
    const site = JSON.parse(localStorage.getItem('layout-editor:site'));
    localStorage.setItem('layout-editor:site', JSON.stringify({ ...site, name: 'My site' }));
    localStorage.removeItem('layout-editor:leftover-cleanup');
    localStorage.removeItem('layout-editor:dev');
  }, { key: SAMPLE_KEY, doc: EDITED });
  await page.goto(`${url}/?w=1440${query}`, { waitUntil: 'load' });
  await settled(page);
  return page.evaluate((key) => localStorage.getItem(key), SAMPLE_KEY);
}

async function stepRemoved(page, url) {
  const before = await seed(page, url, '');
  expect(before === null, 'the Sample page is still stored');
  const list = await items(page);
  expect(!list.includes('Sample page'), `sidebar: ${list.join(' · ')}`);
  expect(list[0] === 'Home', `sidebar starts with ${list[0]}`);
  expect((await page.getByTestId('page-title').inputValue()) === 'Home', 'Home is not open');
  const text = await canvasText(page);
  expect(text.includes('Shop') && !text.includes('Sample page'), 'the menu bar still lists the Sample page');
  const notice = page.getByTestId('landing-notice');
  await notice.waitFor();
  const said = (await notice.innerText()).trim();
  expect(said.startsWith('Removed the engine’s sample page.'), `notice: ${said}`);
  const covered = await notice.evaluate((el) => {
    const n = el.getBoundingClientRect();
    const hits = (b) => n.left < b.right && b.left < n.right && n.top < b.bottom && b.top < n.bottom;
    return ['.topbar', '.toolbar', '.section-bar', '.hintbar', '.sidebar', '.rightpanel']
      .flatMap((sel) => [...document.querySelectorAll(sel)].filter((b) => hits(b.getBoundingClientRect())).map(() => sel));
  });
  expect(covered.length === 0, `the notice covers ${covered.join(', ')}`);
  await shoot(page, 'leftover-after-1440.png');
  return `${list.length} pages, Home open; notice "${said.replace(/\s+/g, ' ')}"`;
}

async function stepUndo(page) {
  await page.getByTestId('landing-undo').click();
  await settled(page);
  const list = await items(page);
  expect(list[0] === 'Sample page', `after Undo: ${list.join(' · ')}`);
  expect((await page.getByTestId('landing-notice').count()) === 0, 'the notice stayed after Undo');
  const back = await page.evaluate((key) => localStorage.getItem(key), SAMPLE_KEY);
  expect(back === JSON.stringify(EDITED), 'Undo did not restore the Sample page byte for byte');
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  const again = await items(page);
  expect(again[0] === 'Sample page', `a reload after Undo ran it again: ${again.join(' · ')}`);
  expect((await page.getByTestId('landing-notice').count()) === 0, 'a notice after the reload');
  return 'restored, and kept after a reload';
}

async function stepDev(page, url) {
  const kept = await seed(page, url, '&dev=1');
  expect(kept === JSON.stringify(EDITED), 'developer mode removed the Sample page');
  const list = await items(page);
  expect(list[0] === 'Sample page', `developer mode sidebar: ${list.join(' · ')}`);
  expect((await page.getByTestId('landing-notice').count()) === 0, 'a notice in developer mode');
  await page.evaluate(() => localStorage.removeItem('layout-editor:dev'));
  return 'kept, no notice';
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
    await step('an edited Sample page leaves the sidebar and the menu bar, with a notice', () => stepRemoved(page, server.url));
    await step('Undo restores it and a reload does not run again', () => stepUndo(page));
    await step('developer mode keeps it', () => stepDev(page, server.url));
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
