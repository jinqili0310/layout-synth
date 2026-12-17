/**
 * The site: a name, a menu bar across the top of every page and a footer at the bottom, edited once; menu links
 * that follow the pages; and "All pages" (docs/editor/site.md).
 *
 *   node e2e/builder-07-site.cjs
 *
 * What it checks:
 *   1. Turning on "Menu bar on every page" puts the site's top first on the page, tagged "every page" (its section row) in the
 *      outline, with one link per page.
 *   2. The top is on a new page too; renaming the page renames its link; deleting it removes the link.
 *   3. The site name, edited once, is the brand on every page and in the sidebar.
 *   4. The footer, turned on and edited once, is last on every page.
 *   5. All pages lists every page (the first one is Home); a card renames a page and leaves it out of the menu.
 *   6. The site's top and footer can't be moved: dragging them does nothing, nothing can be dropped above the top
 *      or below the footer, and the outline does not drag them.
 *   7. Site edits are undoable, one step each: the name, the footer, a page's menu toggle and a rename of another
 *      page in All pages. Undo gives back the identical site (stored JSON) and layout (every box rectangle), and
 *      redo the edit.
 *   8. Download has the top and the footer; Verify reports 0 violations; the site survives a reload.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-site/.
 */
const { chromium } = require('playwright');
const { join } = require('node:path');
const { mkdirSync, readFileSync } = require('node:fs');
const { startEditor, stepper, expect, settled, useShots, laidOut, panelTab, outlineIds, boxOf, verifyNow, selectBlock } = require('./editor-server.cjs');

const SHOTS = join(__dirname, '..', 'docs', 'layout', 'e2e-screenshots', 'builder-07-site');
useShots('builder-07-site');
const shot = (page, name) => page.screenshot({ path: join(SHOTS, name), animations: 'disabled', caret: 'hide' });
const TOP = 'site-top';
const FOOTER = 'site-footer';

const menuText = (page) => boxOf(page, TOP).innerText();
const pageNames = (page) => page.getByTestId('page-item').allInnerTexts();

async function openPage(page, name) {
  await page.getByTestId('page-item').filter({ hasText: name }).click();
  await settled(page);
}

async function stepTop(page) {
  await panelTab(page, 'style');
  await page.getByTestId('site-top').check();
  await settled(page);
  const ids = await outlineIds(page);
  expect(ids[0] === TOP, `first block ${ids[0]}`);
  const tag = await page.locator(`[data-testid=outline-section][data-section=${TOP}] .outline-tag`).innerText();
  expect(tag === 'every page', `tag ${tag}`);
  const links = await page.getByTestId('site-links').locator('li').allInnerTexts();
  const titles = await pageNames(page);
  expect(links.length === titles.length, `${links.length} links for ${titles.length} pages`);
  await shot(page, 'top-on.png');
  return `links ${links.join(', ')}`;
}

async function stepPages(page) {
  await page.getByRole('button', { name: 'New page' }).click();
  await settled(page);
  expect((await outlineIds(page))[0] === TOP, 'no top on the new page');
  await page.getByTestId('page-title').fill('Contact us');
  await settled(page);
  const text = await menuText(page);
  expect(text.includes('Contact us'), `menu: ${text}`);
  await page.getByTestId('page-title').fill('Visit');
  await settled(page);
  const renamed = await menuText(page);
  expect(renamed.includes('Visit') && !renamed.includes('Contact us'), `menu after rename: ${renamed}`);
  return renamed.replace(/\s+/g, ' ');
}

async function stepName(page) {
  await panelTab(page, 'style');
  await page.getByTestId('site-name-input').fill('Harbour Goods');
  await settled(page);
  expect((await menuText(page)).includes('Harbour Goods'), 'brand on this page');
  expect((await page.getByTestId('site-name').innerText()) === 'Harbour Goods', 'sidebar name');
  const first = (await pageNames(page))[0];
  await openPage(page, first);
  expect((await menuText(page)).includes('Harbour Goods'), 'brand on the other page');
  return 'brand on both pages';
}

async function stepFooter(page) {
  await panelTab(page, 'style');
  await page.getByTestId('site-footer').check();
  await page.getByTestId('site-footer-text').fill('Harbour Goods, 1 Quay Street');
  await settled(page);
  const ids = await outlineIds(page);
  expect(ids[ids.length - 1] === FOOTER, `last block ${ids[ids.length - 1]}`);
  await openPage(page, 'Visit');
  const there = await outlineIds(page);
  expect(there[there.length - 1] === FOOTER, 'no footer on the other page');
  expect((await boxOf(page, FOOTER).innerText()).includes('1 Quay Street'), 'footer text');
  await shot(page, 'top-and-footer.png');
  return `${there.length} blocks on Visit`;
}

async function stepAllPages(page) {
  await page.getByTestId('all-pages-open').click();
  const cards = page.getByTestId('page-card');
  const n = await cards.count();
  expect(n === (await pageNames(page)).length, `${n} cards`);
  expect((await cards.first().getByTestId('home-badge').count()) === 1, 'no Home badge on the first page');
  const id = await page.getByTestId('page-card-title').evaluateAll((els) => els.find((el) => el.value === 'Visit')?.closest('[data-page-id]')?.dataset.pageId);
  const visit = page.locator(`[data-testid=page-card][data-page-id="${id}"]`);
  await visit.getByTestId('page-card-title').fill('Find us');
  await shot(page, 'all-pages.png');
  await visit.getByTestId('page-card-menu').uncheck();
  await page.getByTestId('all-pages-close').click();
  await settled(page);
  const text = await menuText(page);
  expect(!text.includes('Find us') && !text.includes('Visit'), `hidden page still linked: ${text}`);
  expect((await page.getByTestId('page-title').inputValue()) === 'Find us', 'rename did not reach the open page');
  await page.getByTestId('all-pages-open').click();
  await visit.getByTestId('page-card-menu').check();
  await page.getByTestId('all-pages-new').click();
  await settled(page);
  const links = () => page.getByTestId('all-pages').getByTestId('site-links').locator('li').count();
  expect((await cards.count()) === n + 1 && (await links()) === n + 1, 'a new page has no card or link');
  await cards.last().getByTestId('page-card-delete').click();
  await settled(page);
  expect((await cards.count()) === n && (await links()) === n, 'a deleted page keeps its card or link');
  await page.keyboard.press('Escape');
  await openPage(page, 'Find us');
  expect((await menuText(page)).includes('Find us'), 'link not back');
  return `${n} cards`;
}

async function stepFixed(page) {
  await openPage(page, (await pageNames(page))[0]);
  const before = await outlineIds(page);
  const b = await boxOf(page, TOP).boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height + 200, { steps: 10 });
  const lifted = await page.getByTestId('move-layer').count();
  await page.mouse.up();
  await settled(page);
  expect(lifted === 0, 'the top lifted');
  expect(JSON.stringify(await outlineIds(page)) === JSON.stringify(before), 'order changed');
  const draggable = await page.locator(`[data-testid=outline-item][data-block-id=${TOP}]`).getAttribute('draggable');
  expect(draggable === 'false', `outline draggable=${draggable}`);
  const other = before[1];
  const o = await boxOf(page, other).boundingBox();
  await page.mouse.move(o.x + o.width / 2, o.y + Math.min(o.height / 2, 20));
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + 3, { steps: 12 });
  const data = await page.getByTestId('move-layer').evaluate((el) => ({ ...el.dataset })).catch(() => undefined);
  const slots = await page.locator('[data-testid=drop-slot][data-key="slot:0"]').count();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await settled(page);
  expect(slots === 0, 'a target above the top');
  expect(data && data.verdict === 'blocked' && /top of every page/.test(data.reason), `dropping above the top: ${JSON.stringify(data)}`);
  await selectBlock(page, TOP);
  expect((await page.locator('[data-testid=selection] [data-shared]').count()) === 1, 'no shared tab');
  return `verdict above the top: ${data && data.verdict} ${data && data.reason ? `(${data.reason})` : ''}`;
}

/** The stored site, the page list and every drawn box's rectangle: what undo must give back exactly. */
const fingerprint = (page) => page.evaluate(() => JSON.stringify({
  site: localStorage.getItem('layout-editor:site'),
  pages: [...document.querySelectorAll('[data-testid=page-item]')].map((el) => el.textContent),
  boxes: [...document.querySelectorAll('[data-testid=page] .lp-box')].map((el) => [el.dataset.block, el.style.left, el.style.top, el.style.width, el.style.height, el.textContent]),
}));

const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

/** Undo or redo from the keyboard, out of the text field (All pages covers the toolbar's buttons). */
async function press(page, redo) {
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.keyboard.press(redo ? `${MOD}+Shift+z` : `${MOD}+z`);
  await settled(page);
}

/** Makes one site edit, then checks that one undo restores `before` exactly and one redo the edit. */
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
  await press(page, false);
  expect((await fingerprint(page)) === before, `${name}: second undo`);
}

async function stepUndo(page) {
  await openPage(page, (await pageNames(page))[0]);
  await panelTab(page, 'style');
  await undoable(page, 'name', () => page.getByTestId('site-name-input').fill('Harbour & Co'));
  await undoable(page, 'footer text', () => page.getByTestId('site-footer-text').fill('Open daily'));
  await undoable(page, 'footer off', () => page.getByTestId('site-footer').uncheck());
  await undoable(page, 'top off', () => page.getByTestId('site-top').uncheck());
  await page.getByTestId('all-pages-open').click();
  const other = page.locator('[data-testid=page-card]').filter({ hasNot: page.getByTestId('home-badge') }).first();
  await undoable(page, 'leave a page out of the menu', () => other.getByTestId('page-card-menu').uncheck());
  await undoable(page, 'rename another page', () => other.getByTestId('page-card-title').fill('Opening hours'));
  await page.getByTestId('all-pages-close').click();
  const ids = await outlineIds(page);
  expect(ids[0] === TOP && ids[ids.length - 1] === FOOTER, 'the top and footer are not back');
  return '6 site edits, each one undo step: identical site and layout';
}

async function stepExport(page) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()]);
  const html = readFileSync(await download.path(), 'utf8');
  expect(html.includes('Harbour Goods') && html.includes('1 Quay Street') && html.includes('Find us'), 'export lacks the site');
  const verified = await verifyNow(page);
  expect(/Verified: 0 violations/.test(verified), verified);
  await page.reload({ waitUntil: 'load' });
  await settled(page);
  const ids = await outlineIds(page);
  expect(ids[0] === TOP && ids[ids.length - 1] === FOOTER, 'site lost on reload');
  expect((await page.getByTestId('site-name').innerText()) === 'Harbour Goods', 'name lost on reload');
  return verified;
}

async function main() {
  const { results, step } = stepper();
  mkdirSync(SHOTS, { recursive: true });
  const editor = await startEditor();
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, acceptDownloads: true });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    page.on('dialog', (d) => d.accept());
    await page.goto(`${editor.url}?sample=engine&w=1315`, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await laidOut(page, (await outlineIds(page)).length);
    await step('the menu bar on every page: first, tagged, a link per page', () => stepTop(page));
    await step('links follow a new page and its renames', () => stepPages(page));
    await step('the site name is the brand on every page', () => stepName(page));
    await step('the footer is last on every page', () => stepFooter(page));
    await step('All pages: cards, Home, rename and the menu toggle', () => stepAllPages(page));
    await step("the top and footer stay first and last and don't move", () => stepFixed(page));
    await step('site edits undo and redo, one step each, to the identical site and layout', () => stepUndo(page));
    await step('Download has the site; Verify passes; it survives a reload', () => stepExport(page));
    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.join('\n'));
    });
    await context.close();
  } finally {
    await browser.close();
    await editor.stop();
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exit(1); });
